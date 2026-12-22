# Vietnam outline (Natural Earth 10m, public domain) -> map.json for map.js. Unit: 1 = the mainland's north-south length.
import json, math, sys
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.ops import unary_union
g = shape(json.load(open(sys.argv[1]))); lat0, lat1 = 8.56, 23.37; K = 1 / (lat1 - lat0); C = math.cos(math.radians(16))
P = lambda lon, lat: ((lon - 106.2) * C * K, (lat - (lat0 + lat1) / 2) * K)
polys = [Polygon([P(*c) for c in p.exterior.coords]) for p in g.geoms]
polys = [p for p in polys if p.area > 2e-5]
land = unary_union([p.simplify(0.0022) for p in polys])
foam = land.buffer(0.016, join_style=1).simplify(0.002); foam2 = land.buffer(0.034).simplify(0.003)
def dump(s):
    s = s.geoms if isinstance(s, MultiPolygon) else [s]
    return [[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords[:-1]] for p in s]
places = {k: [round(v, 4) for v in P(*c)] for k, c in dict(hanoi=(105.85, 21.03), halong=(107.1, 20.9), hue=(107.59, 16.46), danang=(108.2, 16.05), hoian=(108.33, 15.88), saigon=(106.7, 10.78)).items()}
json.dump({'land': dump(land), 'foam': dump(foam), 'foam2': dump(foam2), 'places': places}, open(sys.argv[2], 'w'), separators=(',', ':'))
print(places, sum(len(x) for x in dump(land)), land.bounds)
