"""Renders cell.pkl with Blender (pip install bpy).
   Run: python render.py -- all 1120 960 48 -40,-37.5,...,40 out/"""
import bpy,pickle,numpy as np,math,sys,os,time
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; mode=a[0]; W,Hh,SPP=int(a[1]),int(a[2]),int(a[3]); angs=[float(x) for x in a[4].split(',')]; out=a[5]
D=pickle.load(open('cell.pkl','rb')); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
lin=lambda h:tuple(((c/255)/12.92 if c/255<=.04045 else ((c/255+.055)/1.055)**2.4) for c in bytes.fromhex(h))+(1,)
def mat(n,col,rough,metal=0,coat=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value=col; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; return m
M=dict(white=mat('w',lin('e4e2ec'),.34,0,.25),gray=mat('g',lin('d3d1dc'),.38),black=mat('k',lin('17161f'),.42),gb=mat('gb',lin('1c1b25'),.38),gg=mat('gg',lin('8b8c9c'),.3,.8),blue=mat('b',lin('2a6fd6'),.4),red=mat('r',lin('c0263a'),.4),green=mat('gr',lin('2c9a55'),.4),
 table=mat('t',lin('a8265a'),.5),edge=mat('e',lin('7b1a44'),.6),steel=mat('s',lin('3a3a66'),.45,.3))
def pick(o):
    t=o['mat'].split('_',1)[-1]
    return M[{'white':'white','gray':'gray','black':'black','g_black':'gb','g_gray':'gg','button_blue':'blue','button_red':'red','red':'red','button_green':'green','g_silicone':'gb','g_metal':'gg'}.get(t,'gb')]
for o in D['geoms']:
    me=bpy.data.meshes.new(o['name']); me.from_pydata(o['V'].tolist(),[],o['F'].tolist()); me.validate()
    import bmesh
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(me); bm.free()
    me.materials.append(pick(o)); ob=bpy.data.objects.new(o['name'],me); S.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob; ob.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32)); ob.select_set(False)
def box(sz,loc,m,bev,seg=5,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=(0,0,rot)); o=bpy.context.object; o.scale=sz; bpy.ops.object.transform_apply(scale=True); o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); return o
C=.044; p=D['pads']['L_']; top=p[2]-.006-C/2-C-.002
box((.66,1.22,.036),(.45,0,top-.018),M['table'],.012)
cy=mat('c1',lin('17b8b4'),.36,0,.2); vi=mat('c2',lin('6a3df0'),.36,0,.2); ye=mat('c3',lin('ffc91f'),.36,0,.2)
box((C,C,C),(p[0],p[1],top+C*1.5+.002),cy,.004); box((C,C,C),(p[0]+.003,p[1]-.002,top+C/2),vi,.004); box((C,C,C),(p[0]-.10,p[1]+.13,top+C/2),ye,.004,rot=.5)
# mount: a post behind the table carrying the two bases
H=D['H']; bpy.ops.mesh.primitive_cylinder_add(radius=.062,depth=H-.02-top+.3,location=(-.06,0,(H-.02+top-.3)/2),vertices=96); o=bpy.context.object; o.data.materials.append(M['steel']); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
box((.17,.17,.15),(-.045,0,H-.035),M['steel'],.03)
def light(loc,tgt,e,size,col):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; l.color=col; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o)
T=(.24,-.03,.535)
light((1.25,-1.25,2.35),T,58,.30,(1,.95,.88)); light((-1.1,1.6,1.4),T,34,.9,(.58,.66,1)); light((1.9,1.7,.8),T,6,1.4,(1,.80,.88))
wd=bpy.data.worlds.new('w'); S.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.72,.74,1,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.22
cam=bpy.data.cameras.new('c'); cam.lens=58; cam.shift_y=-40/1120; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=SPP; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.cycles.max_bounces=5; S.cycles.use_adaptive_sampling=True; S.cycles.adaptive_threshold=.03; S.render.use_persistent_data=True
S.render.resolution_x=W; S.render.resolution_y=Hh; S.render.film_transparent=True; S.view_settings.view_transform='Standard'; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
for i,g in enumerate(angs):
    r,el=3.22,math.radians(26); t=math.radians(g)
    co.location=(T[0]+r*math.cos(el)*math.cos(t),T[1]+r*math.cos(el)*math.sin(t),T[2]+r*math.sin(el)); co.rotation_euler=(Vector(T)-co.location).to_track_quat('-Z','Y').to_euler()
    S.render.filepath=os.path.abspath(f'{out}{i:02d}.png'); s=time.time(); bpy.ops.render.render(write_still=True); print('frame',i,g,round(time.time()-s,1),flush=True)
