# How the demos work

## The arm at the top of the page

- **Task.** Pick up a given cube and put it at a given place. Which cube and where is scripted (`arm.src.js`); every movement comes from the network.
- **Input, 14 numbers.** Gripper to cube and gripper to goal in x, y, z, once at normal scale and once squashed with tanh so that the last few centimetres are well resolved, plus "holding" and gripper opening. See `observe` in `policy/pick.mjs`.
- **Output, 4 numbers.** Velocity in x, y, z and open or close, 30 times a second. Joint angles follow from inverse kinematics (`policy/arm-model.mjs`).
- **Network.** 14, 64, 64, 4 with tanh, 5,380 weights.
- **Training.** Behaviour cloning of a scripted controller, then DAgger: the network drives, the controller says what it would have done in each state, and those answers are added to the training data. Pushes and moved cubes are part of training, which is why it recovers when you interfere.
- **Result.** Solved tasks per round: 28%, 89%, 98.3%, then 100% of 400. Final test: 1,999 of 2,000 random tasks. Run `npm run train` to reproduce it.
- **What it is not.** There is no physics engine. A cube counts as grasped if the gripper closes within about 2 cm of its centre. The network is given exact positions, not camera images.

## The learning loop

- **Task.** A simulated wide-angle camera gives a cube's position in the image (2 numbers); the network answers with 3 joint angles. Solved means the gripper would end up within 2 cm.
- **Network.** 2, 32, 32, 3 with tanh, 1,251 weights, trained from scratch every cycle with Adam.
- **Loop.** Test on 128 fixed positions, find the cells that fail most and have few demonstrations, add one demonstration in each of the worst eight, retrain, compare.
- **Gate.** Paired bootstrap over the 128 positions, 2,000 resamples. The new model is kept only if the lower end of the 95% interval of the gain is above zero.
- Everything is computed on the visitor's device. The seeds are fixed, so the first cycles look the same each time.

This is a small illustration of the idea behind AUTODIDACT. It shares no code or data with the hackathon project.

## You against a model (MedFusion AI section)

- **Images.** Head phantoms made of overlapping ellipses, after Shepp and Logan (1974), drawn at 96 x 96 pixels with small random changes and noise. Some contain one extra bright spot. `spot/phantom.mjs` draws them for the page and for training.
- **Network.** Four convolution layers (5x5, then 3x3 with dilation 2 and 3, then 3x3), 12 channels, 3,037 weights. It gives every pixel a score for "a spot is centred here"; the highest score is its pick, and below the cut-off of 0.7 it says there is none.
- **Training.** `spot/train.py`, PyTorch, 9,000 scans, 14 passes. The cut-off was chosen on 2,000 separate scans.
- **Result on 4,000 further scans.** Finds 79% of the spots and clears 86% of the empty scans. On the cleanest quarter that is 95% and 99.7%, on the noisiest scans 59% and 58%.
- **What it is not.** It is not one of the MedFusion models, it was not trained on patient data, and it cannot say anything about real scans.

## The robot cell you can turn (AUTODIDACT section)

33 still images, so it works without 3D support. `cell/pose.py` sets both arms to the joint angles shown in the AUTODIDACT learning station and lets the gripper close; `cell/render.py` renders the result with Blender. The 60 degree mounting angle follows from both grippers pointing straight down. The post, the table size and the cube positions are approximations.

Robot models: Franka FR3 (Apache 2.0) and Robotiq 2F-85 (BSD 2-Clause), from MuJoCo Menagerie, https://github.com/google-deepmind/mujoco_menagerie
