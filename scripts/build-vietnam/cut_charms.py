# Cut the three EZI Collection charms out of Dapo's photo (still in their bags) -> /tmp/vn/<name>_cut.png (alpha outside).
# Hand-placed outlines (crop pixels), refined with GrabCut inside a narrow band. Usage: python cut_charms.py photo.jpg
import cv2, numpy as np, sys, json
im = cv2.imread(sys.argv[1])
C = {
 'train': ((200, 1480, 1120, 1020), [(68,190),(80,165),(300,158),(470,168),(486,150),(470,110),(486,70),(530,50),(575,52),(610,85),(614,130),(600,165),(780,180),(985,184),(1000,160),(1036,162),(1034,850),(1042,970),(945,972),(700,955),(400,945),(25,935),(25,780),(44,775),(55,300)]),
 'rider': ((1690, 1380, 820, 1300), [(225,125),(385,150),(385,110),(420,60),(465,52),(505,85),(512,130),(500,158),(560,180),(675,205),(680,175),(708,170),(700,250),(610,520),(560,670),(570,700),(548,735),(560,775),(615,775),(640,710),(668,705),(670,745),(650,790),(668,830),(680,935),(740,945),(785,1010),(795,1110),(760,1210),(690,1258),(620,1240),(575,1180),(545,1140),(470,1165),(330,1190),(215,1190),(130,1160),(85,1100),(50,1015),(60,960),(110,910),(160,865),(215,850),(205,740),(215,680),(80,665),(45,640),(60,590),(180,420),(145,405),(150,350),(185,260),(200,180)]),
 'map': ((2770, 1400, 880, 1280), [(340,175),(335,110),(370,60),(420,55),(465,95),(462,140),(435,172),(470,235),(560,255),(660,262),(700,245),(750,252),(785,300),(800,480),(838,1160),(825,1172),(150,1240),(120,1210),(118,1025),(75,985),(68,690),(30,640),(45,480),(45,380),(75,315),(200,285),(178,240),(200,205)]),
}
for n, ((x, y, w, h), poly) in C.items():
    c = im[y:y+h, x:x+w].copy()
    P = np.array(poly, np.int32); base = np.zeros((h, w), np.uint8); cv2.fillPoly(base, [P], 255)
    k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1))
    m = np.full((h, w), cv2.GC_BGD, np.uint8)
    m[cv2.dilate(base, k(8)) > 0] = cv2.GC_PR_BGD; m[base > 0] = cv2.GC_PR_FGD; m[cv2.erode(base, k(9)) > 0] = cv2.GC_FGD
    cv2.grabCut(c, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    a = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
    a = cv2.morphologyEx(cv2.morphologyEx(a, cv2.MORPH_OPEN, k(5)), cv2.MORPH_CLOSE, k(9))
    nl, lb, st, _ = cv2.connectedComponentsWithStats(a); a = ((lb == 1 + np.argmax(st[1:, 4])) * 255).astype(np.uint8)
    cs, _ = cv2.findContours(a, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); a[:] = 0; cv2.drawContours(a, cs, -1, 255, -1)
    a = ((cv2.GaussianBlur(a, (0, 0), 3) > 127) * 255).astype(np.uint8)
    ys, xs = np.nonzero(a); x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
    # even out the dull, blue photo a little (levels only; it stays the photo of the real charm)
    c = cv2.convertScaleAbs(c, alpha=1.28, beta=2)
    out = np.dstack([c, cv2.GaussianBlur(a, (0, 0), 1)])[y0:y1, x0:x1]
    cv2.imwrite(f'/tmp/vn/{n}_cut.png', out); print(n, out.shape)
