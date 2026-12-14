const locations = [
  ['Guangzhou', 23.113839, 113.26492300000001],
  ['Beijing', 39.89288, 116.408386],
  ['Harbin', 45.805829, 126.535721],
  ['Puyang', 35.762115, 115.029259],
  ['Changchun', 43.809756, 125.32653799999999],
  ['Shanghai', 31.229243, 121.473083],
  ['Fuzhou', 26.069119, 119.29641700000002],
  ['Anyang', 36.09128, 114.394455],
  ['Liaocheng', 36.454427, 115.98609900000001],
  ['Shenyang', 41.797936, 123.435516],
  ['Zhongshan', 22.506214, 113.394012],
  ['Humenzhen', 22.8144, 113.672919],
  ['Heze', 35.218697, 115.46630900000001],
  ['Shantou, Guangdong, China', 23.353299, 116.68183800000001],
  ['Tianjin', 39.123602, 117.19873700000001],
  ['Kaifeng', 34.789788, 114.346046],
  ['Shaolin Temple', 34.50637100000001, 112.942039],
  ['Tokyo', 35.603719, 139.658203],
  ['Suzhou', 31.306715200000003, 120.57495120000002],
  ['Bangkok', 13.720708400000001, 100.4919434],
  ['Pattaya', 12.9403221, 100.8654785],
  ["Xi'an", 34.3491053, 108.94317630000002],
  ['Seoul', 37.567984, 126.9779205],
  ["Tai'an", 36.2570091, 117.1049881],
  ['ShenZhen', 22.5480743, 114.0490723],
  ['Kyoto', 35.01163629999999, 135.76802939999993],
  ['Nara', 34.68508689999999, 135.8050002],
  ['Osaka', 34.68629709999999, 135.51966089999996],
  ['Wuhan', 30.592849, 114.30553899999995],
  ['Changsha', 28.228209, 112.93881399999998],
  ['Yueyang', 29.356803, 113.12873000000002],
  ['Auckland', -36.8484597, 174.76333150000005],
  ['Hamilton', -37.7870012, 175.27925300000004],
  ['Taupo', -38.6856924, 176.07020979999993],
  ['Hobbiton Movie Set', -37.872194, 175.68321000000003],
  ['Rotorua', -38.1368478, 176.24974610000004],
  ['Waitomo Glowworm Caves', -38.260783, 175.10359849999998],
  ['Hangzhou', 30.2263632, 120.1347282],
  ['Portland', 45.5120892, -122.6605665],
  ['Seattle', 47.6030356, -122.3317648],
  ['San Francisco', 37.7743675, -122.4190606],
  ['San Jose, SF Bay Area', 37.3368282, -121.8934117],
  ['Los Angeles', 34.0522342, -118.2436849],
  ['San Diego', 32.7166092, -117.1518185],
  ['Luoyang', 34.6217736, 112.4539947],
  ['Zhengzhou', 34.7476444, 113.626442],
  ['Xinxiang', 35.3043637, 113.9273751],
  ['Jiaozuo', 35.2070816, 113.2545966],
  ['Qingdao', 36.0683585, 120.3802872],
  ['Chongqing', 29.457207, 106.9364548],
  ['Chengdu', 30.6671228, 104.0607834],
  ["Mountain E'Mei", 29.5337066, 103.3301926],
  ['Toronto', 43.6537866, -79.3821779],
  ['Niagara Falls', 43.0847009, -79.0765263],
  ['Port Hope', 43.949216, -78.2934461],
  ['Elora', 43.6809884, -80.4311526],
  ['Cambridge', 43.3589302, -80.3151684],
  ['Waterloo', 43.4652279, -80.5224138],
  ['Anshan', 41.1046097, 123.0582793],
  ['Montreal', 45.5017005, -73.5672836],
  ['Hamilton', 43.2586499, -79.8682469],
  ['Ottawa', 45.4180443, -75.7005363],
  ['Canoe Lake, Algonquin', 45.5351434, -78.7063506],
  ['Kingston', 44.2306474, -76.4787283],
  ['Cobourg', 43.9572067, -78.1625932],
  ['New York', 40.7052074, -74.0114399],
  ['London', 51.5075609, -0.1277001],
  ['Paris', 48.8563561, 2.3508636],
  ['Huntsville', 45.3266113, -79.217851],
];

const mapContainer = document.getElementById('travel-map');

// The map takes the free part of the viewport, between 320 and 800 pixels.
function fitMapHeight() {
  const top = mapContainer.getBoundingClientRect().top + window.scrollY;
  const free = window.innerHeight - top - 16;
  mapContainer.style.height = `${Math.min(800, Math.max(320, free))}px`;
}

fitMapHeight();

const map = L.map(mapContainer);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

const bounds = L.latLngBounds([]);

for (const [label, latitude, longitude] of locations) {
  const content = document.createElement('div');
  content.textContent = label;

  L.marker([latitude, longitude]).bindPopup(content).addTo(map);
  bounds.extend([latitude, longitude]);
}

// Space at the edges keeps the marker icons inside the initial view.
map.fitBounds(bounds, { padding: [24, 24] });

window.addEventListener('resize', () => {
  fitMapHeight();
  map.invalidateSize();
});
