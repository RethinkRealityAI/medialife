// IZIGENIA proposal page: a QR to the demo for computers (the demo needs a phone camera).
(() => {
  const demo = new URL('case/', location.href).href;
  const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const box = document.getElementById('try-qr');
  if (phone) {
    // on a phone the flyer is on the same screen: send them to the test pictures on another device instead
    document.getElementById('try').innerHTML = '<span><b>Try it now.</b> Open the test pictures on a computer, then tap Play the demo and point your phone at the flyer.</span>';
    return;
  }
  if (box && window.QRCode) {
    QRCode.toString(demo, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0D1026', light: '#F6F7FB' } }, (e, s) => { if (!e) box.innerHTML = s; });
  }
})();
