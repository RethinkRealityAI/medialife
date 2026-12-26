"""Step 1. Straighten the photo and crop it to the 800 x 2000 art space.  python3 crop.py PHOTO WORKDIR"""
import io, sys
from PIL import Image, ImageCms, ImageOps
im = ImageOps.exif_transpose(Image.open(sys.argv[1])); icc = im.info.get('icc_profile')
if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
r = im.convert('RGB').rotate(-9, resample=Image.BICUBIC, center=(1500, 2000)); k = 10 / 3
r.crop((int(230 * k), int(40 * k), int(680 * k), int(1165 * k))).resize((800, 2000), Image.BOX).save(sys.argv[2] + '/art.png')
