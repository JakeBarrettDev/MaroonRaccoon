# Packet, sculpted from code

`frontend/public/models/packet.glb` is made here. There is no Blender file and no
texture: `sculpt.py` describes every part of him as a formula, and the website's
shaders colour him in.

- **His shape and skeleton:** `sculpt.py` (needs Python with `numpy`)
- **Shrinking the file for the web:** `compress.mjs` (the packages it needs are listed at the top)
- **His colours, fur, eyes and mouth:** `frontend/src/components/packet/materials.js`
- **How he moves, sits, curls up and fidgets:** `frontend/src/components/packet/Packet.js`
- **His tricks and idle habits (laptop, cookie, moth, naps):** `frontend/src/components/packet/acts.js`.
  `IDLE` is the order he does them in when left alone, `TAPS` is what each tap brings.
- **How his paws reach for things:** `frontend/src/components/packet/arm.js`
- **The laptop, cookie and moth themselves:** `frontend/src/components/packet/props.js`
- **Lighting, camera and speed control:** `frontend/src/components/PacketScene.jsx`

To rebuild him:

    python sculpt.py raw.glb
    node compress.mjs raw.glb ../../frontend/public/models/packet.glb

The markings in `materials.js` are placed by position, so if you move his eyes or
muzzle in `sculpt.py`, move the matching numbers there too.

His mouth is sculpted open, mid-yawn, so its inside is real. The website shuts it by turning
the `jaw` bone up by `GAPE`, which has the same value in `sculpt.py` and `Packet.js`: change
both together. His tongue has two bones, `blep` (slides out) and `lick` (curls the tip).

His proportions follow a real raccoon standing on its hind legs: small head, heavy
pear-shaped body, slim arms, long feet. Earlier versions had a big cartoon head with
realistic parts on it, and that looked frightening. If you change him, start from photos.

`../packet-pipeline` and `../packet-faces` belong to the earlier Meshy model. Do not
run that pipeline: it writes to the same `packet.glb` and would replace this one.
