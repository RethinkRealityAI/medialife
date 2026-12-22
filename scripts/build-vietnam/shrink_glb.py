# Resize the textures inside a GLB to JPEG without touching mesh/skin/animation. python shrink_glb.py in.glb out.glb 1024
import sys, json, struct, io
from PIL import Image
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); bin_ = b[28+n:]
views = []
im = {i['bufferView']: i for i in j.get('images', [])}
out = bytearray()
for k, v in enumerate(j['bufferViews']):
    d = bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    if k in im:
        p = Image.open(io.BytesIO(d)).convert('RGB').resize((int(sys.argv[3]),) * 2, Image.LANCZOS); f = io.BytesIO(); p.save(f, 'JPEG', quality=88); d = f.getvalue(); im[k]['mimeType'] = 'image/jpeg'
    while len(out) % 4: out.append(0)
    v['byteOffset'] = len(out); v['byteLength'] = len(d); out += d
while len(out) % 4: out.append(0)
j['buffers'] = [{'byteLength': len(out)}]; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + out)
