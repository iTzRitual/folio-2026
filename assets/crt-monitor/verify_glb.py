import json
import math
import struct
from pathlib import Path

root=Path(__file__).resolve().parent
raw=(root/'crt-monitor.glb').read_bytes()
magic,version,length=struct.unpack_from('<III',raw)
assert magic==0x46546C67 and version==2 and length==len(raw)
size,kind=struct.unpack_from('<II',raw,12)
g=json.loads(raw[20:20+size])
assert len(g['materials'])==4
assert not g.get('images')
assert not g.get('cameras')
for n in g['nodes']:
    assert n.get('translation',[0,0,0])==[0,0,0],n['name']
    assert n.get('rotation',[0,0,0,1])==[0,0,0,1],n['name']
    assert n.get('scale',[1,1,1])==[1,1,1],n['name']
triangles=sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])
assert 35000<=triangles<=80000
screen=next(n for n in g['nodes'] if n['name']=='CRT_Screen')
p=g['meshes'][screen['mesh']]['primitives'][0]
a=g['accessors'][p['attributes']['POSITION']]
assert abs(a['max'][0]-.176)<1e-6 and abs(a['min'][0]+.176)<1e-6
assert abs(a['max'][1]-.132)<1e-6 and abs(a['min'][1]+.132)<1e-6
assert abs(a['max'][2])<1e-6
assert 'TEXCOORD_0' in p['attributes']
def mesh_bounds(name):
    node=next(n for n in g['nodes'] if n['name']==name)
    primitive=g['meshes'][node['mesh']]['primitives'][0]
    return g['accessors'][primitive['attributes']['POSITION']]
assert mesh_bounds('CRT_ControlPanel')['max'][2] < mesh_bounds('CRT_Housing')['max'][2]-.01
assert not any(n['name']=='CRT_ControlBay' for n in g['nodes'])
assert mesh_bounds('CRT_StatusDisplay')['max'][2] < .034
assert mesh_bounds('CRT_Housing')['min'][2] < -.45
fascia=mesh_bounds('CRT_ControlPanel')
assert fascia['max'][0] > .224 and fascia['min'][0] < -.224
assert fascia['max'][2] < .025 and fascia['min'][2] > .021
buttons=next(n for n in g['nodes'] if n['name']=='CRT_Buttons')
assert 'COLOR_0' in g['meshes'][buttons['mesh']]['primitives'][0]['attributes']

bin_start=20+size+8

def read_accessor(index, fmt):
    accessor=g['accessors'][index]
    view=g['bufferViews'][accessor['bufferView']]
    element=struct.Struct('<'+fmt)
    stride=view.get('byteStride',element.size)
    start=view.get('byteOffset',0)+accessor.get('byteOffset',0)
    assert stride>=element.size and accessor['count']>0
    assert (accessor['count']-1)*stride+element.size<=view['byteLength']-accessor.get('byteOffset',0)
    return [element.unpack_from(raw,bin_start+start+i*stride) for i in range(accessor['count'])]

def verify_badge():
    node=next(n for n in g['nodes'] if n['name']=='CRT_SonyBadge')
    primitive,=g['meshes'][node['mesh']]['primitives']
    assert primitive.get('mode',4)==4
    position=primitive['attributes']['POSITION']
    bounds=g['accessors'][position]
    assert bounds['componentType']==5126 and bounds['type']=='VEC3'
    points=read_accessor(position,'fff')
    indices=g['accessors'][primitive['indices']]
    assert indices['type']=='SCALAR'
    assert all(g['accessors'][i]['count']==len(points) for i in primitive['attributes'].values())
    fmt={5121:'B',5123:'H',5125:'I'}[indices['componentType']]
    order=[i for i, in read_accessor(primitive['indices'],fmt)]
    assert len(order)%3==0 and set(order)==set(range(len(points))), 'Invalid badge indices'
    assert all(math.isfinite(v) for point in points for v in point), 'Non-finite badge position'
    axes=list(zip(*points))
    low=list(map(min,axes))
    high=list(map(max,axes))
    assert all(abs(a-b)<1e-7 for a,b in zip(low+high,bounds['min']+bounds['max'])), 'Stale badge bounds'
    assert abs(low[0]+.034)<1e-5 and abs(high[0]-.034)<1e-5, 'Badge must span 68 mm'
    assert abs(low[1]+.181483)<1e-5 and abs(high[1]+.169517)<1e-5, 'Badge outside logo rail'
    assert .04434<=low[2]<.045<=high[2]<=.04566, 'Badge depth outside relief'

    def cross(a,b,p):
        return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])

    front=[]
    for i in range(0,len(order),3):
        a,b,c=(points[k] for k in order[i:i+3])
        if cross(a,b,c)>0 and all(abs(v[2]-.045)<1e-6 for v in (a,b,c)):
            front.append((a,b,c))

    def covers(x,y):
        p=(x,y)
        return any(cross(a,b,p)>=0 and cross(b,c,p)>=0 and cross(c,a,p)>=0 for a,b,c in front)

    x,y=-.009775,-.1755
    assert not covers(x,y), 'Filled badge O'
    assert all(covers(x+dx,y+dy) for dx,dy in ((-.006,0),(.006,0),(0,-.0052),(0,.0052))), 'Missing badge O'
    return {'vertices':len(points),'triangles':len(order)//3,'min':low,'max':high,'open_o':True}

badge=verify_badge()
assert all(z>.9 for x,y,z in read_accessor(p['attributes']['NORMAL'],'fff'))
report={'passed':True,'triangles':triangles,'mesh_objects':len(g['meshes']),'materials':len(g['materials']),'bytes':len(raw),'identity_transforms':True,'screen_faces_positive_z':True,'screen_4_3':True,'textures':0,'draw_primitives':sum(len(m['primitives']) for m in g['meshes'])}
report['badge']=badge
(root/'validation.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
