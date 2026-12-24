"""Poses both FR3 arms from the recorded joint angles and writes cell.pkl for render.py.
   Needs: pip install mujoco, and mujoco_menagerie cloned into ./menagerie"""
import mujoco,numpy as np,pickle
L=[.725,1.001,-.304,-1.819,2.012,2.075,-1.587]; R=[-.491,-.568,.582,-2.585,-.867,2.051,.860]
H=0.62; OFF=0.075
w=mujoco.MjSpec(); w.option.gravity=[0,0,0]
def arm(tag,y,roll):
    a=mujoco.MjSpec.from_file('menagerie/franka_fr3/fr3.xml'); g=mujoco.MjSpec.from_file('menagerie/robotiq_2f85/2f85.xml')
    for s in(a,g):
        for k in list(s.keys): s.delete(k)
    site=[s for s in a.sites if s.name=='attachment_site'][0]
    a.attach(g,prefix='g_',site=site)
    f=w.worldbody.add_frame(pos=[0,y,H],quat=[np.cos(roll/2),np.sin(roll/2),0,0]); w.attach(a,prefix=tag,frame=f)
arm('L_',OFF,np.radians(-60)); arm('R_',-OFF,np.radians(60))
m=w.compile(); d=mujoco.MjData(m)
def setarm():
    for t,q in(('L_',L),('R_',R)):
        for i,v in enumerate(q): 
            j=m.joint(f'{t}fr3_joint{i+1}'); d.qpos[j.qposadr[0]]=v; d.qvel[j.dofadr[0]]=0
setarm(); acts=[m.actuator(i).name for i in range(m.nu)]; print(acts)
for i,n in enumerate(acts):
    if 'finger' in n or 'g_' in n: d.ctrl[i]=112 if n.startswith('L_') else 0
    else: k=int(n[-1])-1; d.ctrl[i]=(L if n.startswith('L_') else R)[k]
for _ in range(2500): mujoco.mj_step(m,d); setarm()
mujoco.mj_forward(m,d)
out=[]
for g in range(m.ngeom):
    if m.geom_type[g]!=mujoco.mjtGeom.mjGEOM_MESH or m.geom_group[g]>2: continue
    k=m.geom_dataid[g]; va,vn,fa,fn=m.mesh_vertadr[k],m.mesh_vertnum[k],m.mesh_faceadr[k],m.mesh_facenum[k]
    V=m.mesh_vert[va:va+vn]@d.geom_xmat[g].reshape(3,3).T+d.geom_xpos[g]; F=m.mesh_face[fa:fa+fn]
    mt=m.geom_matid[g]; c=(m.mat_rgba[mt] if mt>=0 else m.geom_rgba[g]).tolist()
    out.append(dict(name=m.mesh(k).name,V=V.astype('f4'),F=F.copy(),c=c,mat=m.mat(mt).name if mt>=0 else ''))
pads={t:np.mean([d.geom_xpos[g] for g in range(m.ngeom) if (m.body(m.geom_bodyid[g]).name or '').startswith(t) and 'pad' in m.body(m.geom_bodyid[g]).name],0) for t in('L_','R_')}
pickle.dump(dict(geoms=out,pads=pads,H=H,OFF=OFF),open('cell.pkl','wb'))
print(len(out),sum(len(o['F']) for o in out),pads); print({(o['mat'],tuple(np.round(o['c'],2))) for o in out})
allp=np.concatenate([o['V'] for o in out]); print(allp.min(0),allp.max(0))
gl=[o for o in out if o['name'].startswith('L_g_')]; print('L gripper zmin',min(o['V'][:,2].min() for o in gl))
