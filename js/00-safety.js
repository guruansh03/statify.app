/* index.html opened on its own (file preview, copied without vendor/): load the same
   pinned versions from cdnjs. document.write keeps them in order, before the app scripts run. */
(function () {
  var cdn = 'https://cdnjs.cloudflare.com/ajax/libs/';
  var libs = [
    [typeof gsap, 'gsap/3.12.5/gsap.min.js'],
    [typeof ScrollTrigger, 'gsap/3.12.5/ScrollTrigger.min.js'],
    [typeof Chart, 'Chart.js/4.4.1/chart.umd.min.js'],
    [typeof html2canvas, 'html2canvas/1.4.1/html2canvas.min.js'],
    [typeof JSZip, 'jszip/3.10.1/jszip.min.js']
  ];
  libs.forEach(function (l) {
    if (l[0] === 'undefined') document.write('<script src="' + cdn + l[1] + '" crossorigin="anonymous"><\/script>');
  });
})();
