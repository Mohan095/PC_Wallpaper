import * as THREE from "../vendor/three.module.min.js";

// Angler Pond — Originkit

// Delivered by Originkit · stack: nextjs

/* ------------------------------------------------------------------ *
 *  AnglerPond
 *
 *  A shallow koi pond seen from straight above. Koi swim their loops
 *  round the pond and flee the pointer, the water ripples where the
 *  pointer moves and splashes where it taps, lily pads, lotus flowers
 *  and maple leaves drift and bob on the swell, and an angler sitting
 *  on the dock casts, waits, feels a koi nibble and strikes.
 *
 *  Everything on screen is drawn here: the pebble floor, its caustic
 *  net, the mossy boulders, the dock, every koi's skin, the pads,
 *  flowers, leaves and the angler are shaders; nothing is loaded.
 *
 *  Water is a height field on a 384 x 230 grid stepped at 45 Hz. Koi
 *  are 40-joint ropes steered round an elliptical lane with look-ahead
 *  collision costs, bending at most a set angle per joint. A sun-side
 *  shadow map carries the koi, pads and rod onto the floor.
 *
 *  Framing and cost:
 *  - The frame is contained, never cropped: a frame wider or taller
 *    than 2000:1116 shows more bank round the same pond (beyond the
 *    composition the bank carries on as boulders).
 *  - The floor is baked into a texture at screen density, and only
 *    again when the view leaves it or its density drifts; the shadow
 *    map is 1024 px and soft. Neither costs more than a lookup a frame.
 *  - Frames are paced at 60 fps on high-refresh screens, paused off
 *    screen or in a hidden tab, and the pixel ratio steps down on slow
 *    frames (floor 0.6) and back up when they are quick again. A still
 *    pond stops drawing; drifting leaves alone get a 12 fps tick.
 *  - Koi look-ahead skips any probe that clears a koi's bounding
 *    circle, which leaves every steering choice unchanged.
 * ------------------------------------------------------------------ */

// Top-level switches and sliders: the ones reached for on every instance.
const DEFAULT_KOI_COUNT = 5
const DEFAULT_KOI_SPEED = 1
const DEFAULT_DOCK = true
const DEFAULT_ANGLER = true
const DEFAULT_FISHING = true
const DEFAULT_BITE_AFTER = 5
const DEFAULT_LILY_PADS = true
const DEFAULT_LEAVES = true
const DEFAULT_BACKGROUND = "#7fb9ab"
// Groups: the detail behind them.
const DEFAULT_WATER = {
	ripples: 1, glints: 1, crests: 1, shimmer: 1, drips: true, dripEvery: 5, kisses: true,
	tint: "#ffffff", crestColor: "#f7fdfc", sunColor: "#fffcf3",
}
const DEFAULT_SHADOWS = { strength: 1, softness: 2.4, color: "#83a9bc" }
const DEFAULT_COLORS = {
	koi: "#ffffff", pads: "#ffffff", lotus: "#ffffff", leaves: "#ffffff", rocks: "#ffffff", dock: "#ffffff",
	angler: "#ffffff", rod: "#ffffff", line: "#ecf1ed", float: "#ffffff", brightness: 1, warmth: 0, saturation: 1,
}
const DEFAULT_TOUCH = { follow: true, wake: 1, splash: true, strength: 1, push: 1, shy: 1 }
const DEFAULT_PLACEMENT = { x: 0, y: 0, angle: 0, tilt: 0 }
const DEFAULT_ADVANCED = { damping: 0.986, ringSpeed: 0.34, glintPower: 700, fishDepth: 0.31, pixelRatio: 1.5 }










// What the engine reads each frame, gathered from the props.


/* ------------------------------ layout ----------------------------- */

// The composition is laid out on a 2000 x 1116 plate; one plate pixel is
// HT world units, so the plate spans 16 x 8.928 units at the water line.
const PW = 2000
const PH = 1116
const HT = 16 / PW
const FW = PW * HT
const FH = PH * HT
const REF_ASPECT = PW / PH
const CAM_H = 16.6 // camera height above the water
const FLOOR_Y = -1 // the floor lies one unit below the surface
const SUN = new THREE.Vector3(0.509, 1, -0.747).normalize()

// Boulders that break into the pond: x, y, radius in plate pixels.
const ROCKS = [
	178, 1114, 127, 62, 0, 124, 0, 938, 112, 1998, 0, 102, 1998, 1018, 91, 0, 240, 80, 1788, 1114, 77, 1998, 1092, 75,
	76, 1114, 69, 1998, 826, 63, 90, 930, 61, 1778, 0, 60, 1998, 760, 59, 1998, 202, 58, 104, 1044, 56, 0, 848, 54,
	78, 98, 54, 72, 992, 52, 0, 1114, 51, 62, 224, 50, 138, 64, 50, 1726, 1114, 50, 58, 268, 50, 1916, 0, 47,
	1984, 82, 46, 1728, 0, 42, 380, 1114, 42, 1998, 250, 39, 1928, 998, 38, 280, 1114, 37, 1942, 1066, 36, 162, 0, 35,
	1950, 68, 35, 0, 78, 34, 0, 804, 34, 1998, 282, 34, 214, 0, 33, 1944, 968, 32, 1998, 878, 31, 274, 1080, 30,
	212, 1018, 30, 80, 142, 30, 1998, 944, 30, 238, 1032, 30, 1828, 0, 28, 160, 1014, 28, 124, 894, 28,
]
const NR = ROCKS.length / 3
// The dock runs in from the left edge; two posts stand at its pond end.
const DOCK_X1 = 424
const DOCK_Y0 = 328
const DOCK_Y1 = 763
const POSTS = [455, 367, 22, 455, 725, 22]

// Floating things: kind (0 pad, 1 lotus, 2 leaf), id, the pad it sits on (-1 none), stack, x, y, radius (plate px).
const FLOATS = [
	0, 0, -1, 0, 527, 97, 62.6, 0, 1, -1, 0, 693, 115, 58.3, 0, 2, -1, 0, 368, 193, 51.8, 0, 3, -1, 0, 575, 236, 63.7,
	1, 4, 3, 0, 632, 196, 50.4, 0, 5, -1, 2, 507, 876, 52.9, 0, 6, -1, 0, 442, 936, 56.2, 0, 7, -1, 0, 556, 926, 49.7,
	0, 8, -1, 1, 498, 1012, 51.8, 0, 9, -1, 0, 622, 1026, 54, 1, 10, 7, 0, 523, 955, 51.6, 0, 11, -1, 0, 1845, 340, 52.9,
	0, 12, -1, 0, 1772, 855, 41, 0, 13, -1, 0, 1842, 920, 47.5, 2, 14, -1, 0, 295, 276, 45, 2, 15, -1, 0, 1510, 82, 45,
	2, 16, -1, 0, 1890, 450, 41.2, 2, 17, -1, 0, 1624, 990, 48.8,
]

// The angler, in plate pixels: his figure's box, hat centre and radius,
// the rod's butt, grip and tip, and where the float rests.
const MAN = { x0: 0, y0: 318, x1: 430, y1: 792 }
const HAT = { c: [229, 531], r: 77 }
const ROD = { butt: [315, 562], grip: [370, 560], tip: [848, 542], half: 7 }
const HANDS = { x0: 341, y0: 525, x1: 398, y1: 590 }
const BOB = { c: [1000, 557], r: 14 }

// Each koi's resting pose (40 spine joints, plate px) and body half-width per joint.
const FISH_SPINES = [
	[965.6,209.4,958,211.2,950.4,212.5,942.7,213.5,935.1,215,927.6,216.7,920,218.4,912.5,220.1,905,222,897.4,223.7,889.8,225.3,882.3,227.1,874.9,229.3,867.5,231.7,860.1,234.2,852.9,237,845.8,240,838.7,243.1,831.5,245.9,824.1,248.4,816.9,251.3,809.9,254.6,803,258.1,796.2,261.8,789.6,265.8,783.2,270.2,777.1,274.9,771.2,280,765.6,285.3,760.1,290.8,754.8,296.4,749.7,302.2,745.1,308.4,741.2,315.2,738.1,322.3,734.8,329.3,730.5,335.7,725.7,341.8,720.9,347.9,716.3,354.1],
	[1355.4,215,1349,211.2,1342.7,207.1,1336.5,202.8,1330.2,198.7,1323.7,194.9,1317.2,191.1,1310.8,187.4,1304.4,183.4,1298.2,179.2,1291.9,175.1,1285.5,171.2,1278.9,167.6,1272.2,164.2,1265.5,160.8,1258.7,157.7,1251.6,155.1,1244.4,153,1237.5,150.1,1231,146.4,1224.5,142.6,1217.9,139,1211.2,135.7,1204.2,132.9,1197,130.6,1189.8,128.7,1182.5,127,1175.1,125.6,1167.7,124.3,1160.3,123.2,1152.8,122.2,1145.4,121.4,1137.9,121,1130.4,121.7,1123,122.7,1115.5,123.3,1108,122.9,1100.7,121.5,1093.2,120.3,1085.8,119.9],
	[1352.4,326.8,1345.3,325.8,1338.5,323.7,1332.3,320.2,1326.4,316.1,1320.5,312.1,1314.5,308.2,1308.4,304.4,1302.5,300.5,1296.5,296.6,1290.3,292.9,1284.1,289.4,1277.9,285.9,1271.6,282.5,1265.3,279,1259,275.6,1252.6,272.5,1246.1,269.4,1239.8,266.1,1233.5,262.7,1227.1,259.5,1220.6,256.6,1214,253.9,1207.3,251.3,1200.6,248.8,1193.8,246.6,1186.9,244.7,1179.9,243.1,1172.9,241.9,1165.8,240.8,1158.7,240.1,1151.6,239.9,1144.4,239.8,1137.3,240,1130.1,240.6,1123,241.3,1115.9,241.4,1108.7,240.8,1101.6,240.3,1094.5,239.8],
	[1724.8,469.5,1721.9,462.1,1719.1,454.6,1716.4,447.2,1713.8,439.7,1710.7,432.3,1707.5,425.1,1704.3,417.8,1701.1,410.5,1697.8,403.3,1694.6,396,1691.3,388.8,1687.9,381.6,1684.5,374.4,1680.8,367.3,1677.1,360.3,1673.3,353.4,1669.6,346.3,1666.1,339.2,1662.5,332.1,1658.5,325.2,1654.3,318.5,1650,311.8,1645.3,305.3,1640.3,299.2,1634.9,293.4,1629.3,287.7,1623.6,282.2,1617.8,276.8,1611.7,271.6,1605.3,266.8,1598.8,262.3,1592.3,257.7,1585.5,253.7,1578.1,250.7,1570.8,247.5,1564.2,243.1,1558.1,238.1,1551.8,233.2,1545.2,228.8],
	[1469.9,377.6,1475.2,382.9,1480.5,388.2,1485.9,393.6,1491.2,398.9,1496.5,404.3,1501.7,409.7,1506.9,415.2,1512.1,420.6,1517.5,425.9,1522.8,431.2,1528,436.6,1533.2,442.1,1538.3,447.7,1543.3,453.2,1548.4,458.8,1553.3,464.5,1558,470.4,1562.9,476.1,1568,481.7,1572.8,487.5,1576.8,493.8,1580.4,500.5,1583.9,507.1,1587.5,513.8,1590.8,520.5,1593.8,527.5,1596.5,534.5,1598.5,541.7,1599.9,549.1,1600.8,556.6,1601.3,564.1,1601.9,571.6,1602.1,579.2,1601.7,586.7,1601.2,594.2,1601.2,601.7,1601.4,609.3,1601.1,616.8,1600.2,624.3],
	[779.1,864.8,772.8,860.2,766.7,855.4,761,850.2,755.4,844.9,749.8,839.5,744.2,834.1,738.6,828.7,733.1,823.3,727.7,817.8,722.2,812.3,716.7,806.8,711.2,801.3,705.7,795.9,700.3,790.4,694.9,784.8,689.9,778.9,685.1,772.7,680.4,766.6,675.7,760.4,671.1,754.1,666.6,747.9,662.1,741.5,658.3,734.8,655.1,727.7,652.5,720.5,649.8,713.2,647.3,705.8,645.5,698.3,644.3,690.6,643.2,683,642.6,675.2,642.5,667.5,643.1,659.8,644.2,652.1,645,644.4,645,636.6,644.7,628.9,644.6,621.1,644.6,613.4],
	[1464,711,1457,714.3,1450.1,717.8,1443.4,721.7,1436.8,725.7,1430.2,729.6,1423.5,733.6,1417,737.7,1410.7,742.2,1404.4,746.7,1398,751,1391.5,755.2,1385,759.4,1378.5,763.5,1372.1,767.8,1365.6,772.1,1359.1,776.2,1352.5,780.2,1345.8,784.2,1339.1,787.9,1332.2,791.5,1325.4,795,1318.4,798.3,1311.2,801.2,1304,804,1296.7,806.5,1289.3,808.8,1282,811.2,1274.4,812.8,1266.7,813.7,1259,814.3,1251.3,814.6,1243.6,814.5,1235.9,813.7,1228.3,812.2,1220.8,810.3,1213.4,808.3,1205.8,806.8,1198.1,806,1190.4,806.0],
	[1705.1,683.3,1700,689.1,1695,695,1690.6,701.3,1687.1,708.2,1684,715.3,1680.9,722.4,1677.7,729.4,1674.4,736.5,1670.8,743.3,1666.7,749.9,1662.8,756.5,1659.2,763.3,1655.8,770.3,1652.1,777.1,1648,783.6,1643.7,790.1,1639.5,796.6,1635,802.8,1630,808.7,1624.6,814.3,1619.2,819.8,1613.7,825.2,1608.2,830.7,1602.7,836.1,1596.9,841.2,1590.8,846,1584.5,850.5,1577.9,854.4,1571,857.9,1564,861.2,1556.9,864.4,1549.7,867.1,1542.2,869,1534.5,870.1,1526.8,870.5,1519.1,870.8,1511.5,872,1504,874,1496.4,875.4],
	[1228.2,957.9,1220.4,957.9,1212.7,957.9,1204.9,958,1197.2,958.6,1189.5,959.4,1181.8,960,1174,960.7,1166.3,961.2,1158.5,961.5,1150.8,961.9,1143,962.4,1135.3,963.1,1127.6,963.6,1119.8,963.7,1112.1,963.7,1104.3,963.7,1096.5,963.7,1088.8,963.7,1081,963.7,1073.3,963.6,1065.5,963.2,1057.8,962.4,1050.1,961.4,1042.5,960,1035,958.2,1027.5,956.2,1020.1,953.8,1012.9,950.9,1005.8,947.7,998.8,944.4,991.7,941.2,985,937.3,979.1,932.4,973.5,927,967.8,921.7,961.8,916.9,955.4,912.4,949.4,907.5,944,901.9],
]
const FISH_WIDTHS = [
	[0.7,9.2,14.2,18.2,21.3,23.3,24.7,26.1,26.9,28.9,31.9,29.7,29.2,28.6,28,27.2,26.7,25.7,24.4,22.5,20.3,19.5,18.5,17.2,15.8,14.8,13.4,12,10.3,9.2,7.2,5.9,5.1,6.6,6.8,7.4,6.6,3.8,2.8,0.7],
	[0.7,8.6,13.8,18.2,21.1,23.3,25.4,26.7,28.2,30.1,31.4,29.2,28.8,28.8,28.5,27.4,27.2,24.9,22.7,20.6,19.5,18.9,17.9,16.4,15.4,14.5,13.2,11.6,10.9,9.2,7.6,5.8,4.7,5.1,7.3,8,7.3,4.8,2.9,1.5],
	[0.7,8,13.6,17.8,19.8,21.3,23.3,24.6,25.4,27.8,28.6,27.4,26.7,26.4,25.7,25.4,25.2,25,23,20.6,19.5,18.2,16.4,15.7,14.5,13.7,12.3,11.1,9.9,8.7,7.6,5.7,4.4,5.1,5.8,6.5,7.6,5.9,2.9,1.5],
	[0.7,8.3,14.4,18.2,21.6,24.4,26.4,28.5,29.8,30.5,32.3,31.1,30.5,30.2,29.5,28.8,27.8,27.4,25,23.6,22.3,20.9,19.2,17.9,15.8,14.4,13.4,13.4,11,10.3,8.9,6.9,6.9,8.6,8,9.2,8.2,5.1,3.8,0.7],
	[0.7,7.6,13.8,17.3,20.5,22.3,24.3,26.4,27.4,29.9,32.9,30.9,28.5,27.4,27.4,26.7,26.7,26.1,24.4,22.6,20.3,19.2,18,16.9,15.8,15.1,14.1,12.7,10.9,8.7,8.3,6.5,5.7,5.1,6.5,8,7.3,5.1,4.2,2.5],
	[0.7,8.2,14,17.7,21,23.3,24.4,25.7,28.1,31.5,30.9,27.4,26.7,26.4,26.4,26.4,26.1,26.4,23.8,21.3,19.5,19.2,18.2,17.2,15.8,13.4,12.8,11.4,10,8,7.1,5.4,5.1,5.4,6.5,8,6.9,4.4,3.6,0.7],
	[0.7,8,14.1,17.4,21.1,23.6,25.5,27.4,28.5,30.9,32.6,30.8,29.7,28.8,28.5,27.7,27.4,26.7,26.7,24.7,23.3,21.3,19.5,17.9,16.4,15.3,13.8,13.1,11.5,9.4,7.6,6.1,4.4,3.9,4.4,5.7,6.8,6.8,2.9,4.7],
	[0.7,7.9,13.6,16.7,21,22.3,24,24.7,27.1,28.6,28.8,27.1,26.5,26.1,25.7,25.4,24.4,23.6,24.1,22.6,20,18.5,17.2,16.4,15.1,13.4,13.4,10.3,9.7,8.6,6.9,4.8,2.8,2.9,3.6,5.1,5.1,4.4,1.5,0.7],
	[0.7,8.7,13.4,16.9,20.3,22.5,24,25,26.5,29.8,32.4,29.8,27.2,26.9,25.7,24.7,24,23.3,21.8,21.1,20.3,18,16.7,15.3,14.5,13,12.1,10.5,8,7.3,5.1,5.1,4.5,2.8,3.8,4.8,3.1,0.7,1,0.7],
]
// Variety per koi: 0 kohaku, 1 sanke, 2 kujaku, 3 yamabuki, 4 showa, 5 kohaku, 6 orange ogon, 7 platinum, 8 showa.
const FISH_LEN = [302.1, 292.8, 278.9, 310, 293.8, 302.4, 301.4, 301.6, 302.5]
const FISH_HW = 74 // half-width of each koi's strip, fins included (plate px)
// Each koi's markings, laid out as on a show koi: a head spot (s centre,
// half-length along the body, half-width across it as a share of the body),
// then red (or orange) patches and black (sumi) patches as (s, across, half-length,
// half-width). Noise warps every edge, so they read as painted, not stamped.
const KOI_MARKS = [
	{ head: [0.11, 0.06, 0.72], red: [[0.305, 0, 0.08, 1.1], [0.5, 0.05, 0.055, 0.85], [0.655, 0.1, 0.055, 0.8]], black: [] },
	{ head: [0.15, 0.085, 0.85], red: [[0.41, -0.1, 0.04, 0.8], [0.63, -0.2, 0.035, 0.6]], black: [[0.29, -0.25, 0.045, 1], [0.52, -0.4, 0.07, 0.75], [0.46, 0.65, 0.04, 0.35], [0.77, 0, 0.025, 0.5]] },
	{ head: [0.1, 0.05, 0.6], red: [[0.27, 0, 0.06, 0.9], [0.48, 0.1, 0.05, 0.75], [0.66, 0.15, 0.05, 0.6]], black: [[0.33, -0.55, 0.025, 0.35], [0.55, 0.3, 0.02, 0.3], [0.6, -0.4, 0.025, 0.35]] },
	{ head: [0, 0, 0], red: [], black: [] },
	{ head: [0.11, 0.075, 0.95], red: [[0.3, 0.15, 0.07, 0.75], [0.48, -0.1, 0.06, 0.7], [0.66, 0.2, 0.04, 0.55]], black: [[0.05, 0.3, 0.028, 0.55], [0.1, -0.62, 0.04, 0.42], [0.4, -0.3, 0.05, 0.8], [0.58, 0.3, 0.06, 0.7], [0.73, -0.1, 0.06, 0.9]] },
	{ head: [0.09, 0.07, 0.9], red: [[0.3, 0, 0.09, 1.1], [0.5, 0.15, 0.05, 0.75], [0.64, -0.05, 0.04, 0.65]], black: [] },
	{ head: [0, 0, 0], red: [], black: [] },
	{ head: [0, 0, 0], red: [], black: [] },
	{ head: [0.11, 0.06, 0.75], red: [[0.3, -0.1, 0.06, 0.9], [0.52, 0.1, 0.06, 0.8]], black: [[0.07, 0.45, 0.03, 0.5], [0.2, 0.3, 0.05, 0.8], [0.42, -0.3, 0.05, 0.9], [0.6, 0.2, 0.04, 0.6], [0.72, -0.1, 0.05, 0.8]] },
]

/* ------------------------------ helpers ---------------------------- */

/** A koi's markings as shader uniforms (unused slots are zero). */
function koiMarks(fi) {
	const m = KOI_MARKS[fi]
	// patches are drawn a touch larger than listed: the warp eats into their edges
	const v4 = (a) => (a ? new THREE.Vector4(a[0], a[1], a[2] * 1.22, a[3] * 1.18) : new THREE.Vector4())
	return {
		uHead: { value: new THREE.Vector3(m.head[0], m.head[1] * 1.12, (m.head[2] || 1) * 1.1) },
		uRed: { value: [0, 1, 2, 3].map((i) => v4(m.red[i])) },
		uBlk: { value: [0, 1, 2, 3, 4].map((i) => v4(m.black[i])) },
	}
}


const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
// Fastest the head's first segment may turn, rad/s. Steering never asks for more
// than about 0.9; only a sideways shove did, and that whipped the tail.
const HEAD_TURN_MAX = 1.5
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const ease = (x) => x * x * (3 - 2 * x)

function wob(dx, dy, i) {
	const a = Math.atan2(dy, dx)
	return 1 + 0.07 * Math.sin(3 * a + i * 1.7) + 0.045 * Math.sin(5 * a + i * 2.9) + 0.03 * Math.sin(8 * a + i * 4.1)
}
/** How far inside the nearest boulder a plate point is (px; > 0 is rock). */
const ROCK_K = 24 // how smoothly neighbouring boulders merge (px)
const ROCK_GROW = 1.08 // the discs are inscribed in the bank, so they are grown to fill it
function smax(a, b, k) {
	const h = Math.max(k - Math.abs(a - b), 0) / k
	return Math.max(a, b) + h * h * k * 0.25
}
function rockDepth(px, py) {
	let v = -1e5
	for (let i = 0; i < NR; i++) {
		const dx = px - ROCKS[i * 3], dy = py - ROCKS[i * 3 + 1], r = ROCKS[i * 3 + 2] * ROCK_GROW
		const d = Math.hypot(dx, dy)
		if (d > r * 1.25 + 40) continue
		v = smax(v, r * (1 + (wob(dx, dy, i) - 1) * Math.min(1, d / (r * 0.7))) - d, ROCK_K)
	}
	return v
}
function onDock(px, py) {
	if (px < DOCK_X1 && py > DOCK_Y0 && py < DOCK_Y1) return true
	for (let i = 0; i < POSTS.length; i += 3) if (Math.hypot(px - POSTS[i], py - POSTS[i + 1]) < POSTS[i + 2]) return true
	return false
}
/** 1 over open water, 0 over rock, dock (when shown) or outside the plate; x, z in water-line units. */
function waterAt(x, z, dock) {
	const u = 0.5 + x / FW, v = 0.5 + z / FH
	if (u < 0 || u > 1 || v < 0 || v > 1) return 0
	const px = u * PW, py = v * PH
	return rockDepth(px, py) > 0 || (dock && onDock(px, py)) ? 0 : 1
}

/* ------------------------------ shaders ---------------------------- */

const GLSL_NOISE = `
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
	return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
`

// Colour grade shared by every surface drawn to screen.
const GLSL_GRADE = `
uniform float uExposure, uWarmth, uSat;
vec3 mfGrade(vec3 c) {
	c *= uExposure * vec3(1.0 + 0.12 * uWarmth, 1.0 + 0.02 * uWarmth, 1.0 - 0.14 * uWarmth);
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	return uSat == 1.0 ? c : mix(vec3(l), c, uSat);
}`

// The wave grid is packed into an RGBA8 texture: height, slope x, slope z, curvature.
const WAVE_H = 0.08, WAVE_S = 1.2, WAVE_C = 0.04
const GLSL_WAVE = `
uniform sampler2D uWave; uniform vec4 uWaveRect;
vec4 mfWave(vec2 xz) {
	vec4 t = textureLod(uWave, (xz - uWaveRect.xy) / uWaveRect.zw, 0.0) - 128.0 / 255.0;
	return vec4(t.r * ${((WAVE_H * 255) / 127).toFixed(5)}, t.g * ${((WAVE_S * 255) / 127).toFixed(5)}, t.b * ${((WAVE_S * 255) / 127).toFixed(5)}, t.a * ${((WAVE_C * 255) / 127).toFixed(5)});
}`

const VS_UV = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"

// The floor and banks, baked into a texture covering the visible floor.
// Works in plate pixels (y down). Alpha is the water mask.
const FS_BAKE = `
varying vec2 vUv;
uniform vec4 uRect; uniform vec3 uRocks[${NR}]; uniform vec3 uShade; uniform float uPx, uDock;
const vec3 SUN = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
${GLSL_NOISE}
float wob(vec2 d, float i){ float a = atan(d.y, d.x); return 1. + .07 * sin(3. * a + i * 1.7) + .045 * sin(5. * a + i * 2.9) + .03 * sin(8. * a + i * 4.1); }
float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float outside(vec2 P){ vec2 q = abs(P - vec2(1000., 558.)) - vec2(1000., 558.); return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
// how far inside the bank a point is (px): boulder discs merged smoothly, and
// beyond the plate's edge the bank carries on as more boulders
float bankNear(vec2 P){
	float v = -1e5;
	for (int i = 0; i < ${NR}; i++) {
		vec3 R = uRocks[i]; R.z *= ${ROCK_GROW}; vec2 d = P - R.xy; float L = length(d);
		if (L > R.z * 1.25 + 40.) continue;
		v = smax(v, R.z * (1. + (wob(d, float(i)) - 1.) * min(1., L / (R.z * .7))) - L, ${ROCK_K}.);
	}
	return v;
}
float bank(vec2 P){
	float v = bankNear(P);
	// cells are wider than a boulder's reach plus the floor's 48 px wet margin,
	// so the 3 x 3 neighbourhood never cuts one off
	vec2 g0 = floor(P / 170.);
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = g0 + vec2(i, j), c = (g + .25 + .5 * h22(g)) * 170.;
		float r = clamp(outside(c) - 40., 0., 72. + 28. * h12(g + 7.));
		if (r < 2.) continue;
		vec2 d = P - c;
		float L = length(d);
		v = smax(v, r * (1. + (wob(d, h12(g) * 40.) - 1.) * min(1., L / (r * .7))) - L, ${ROCK_K}.);
	}
	return v;
}
// distance to the crack between two boulders
float split(vec2 P, out vec2 id){
	vec2 p = P / 230. + (vec2(vn(P / 110.), vn(P / 110. + 7.)) - .5) * .3;
	vec2 g0 = floor(p); float f1 = 9., f2 = 9.; id = g0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = g0 + vec2(i, j); float d = length(p - g - .15 - .7 * h22(g + 3.));
		if (d < f1) { f2 = f1; f1 = d; id = g; } else if (d < f2) f2 = d;
	}
	return (f2 - f1) * 230. * .5;
}
float rockH(vec2 P){
	vec2 id; float v = bank(P), e = split(P, id);
	float d = min(v, e * 1.15 + 3.);
	float x = clamp(d / 62., 0., 1.);
	return 62. * sqrt(1. - (1. - x) * (1. - x)) + 6. * fbm(P / 22.);
}
float plankEnd(float k, float s){ return s + 7. * (h12(vec2(k, s)) - .5); }
float dock(vec2 P){
	if (uDock < .5) return -1e5;
	float k = floor((P.x + 10.) / 57.);
	float y0 = plankEnd(k, ${DOCK_Y0}.), y1 = plankEnd(k + 40., ${DOCK_Y1}.);
	float v = min(min(P.y - y0, y1 - P.y), ${DOCK_X1}. - P.x);
	for (int i = 0; i < 2; i++) { vec3 p = i == 0 ? vec3(${POSTS[0]}., ${POSTS[1]}., ${POSTS[2]}.) : vec3(${POSTS[3]}., ${POSTS[4]}., ${POSTS[5]}.); v = max(v, p.z - length(P - p.xy)); }
	return v;
}
float caster(vec2 P){ return max(bankNear(P), dock(P)); }

vec3 pebbles(vec2 P, vec3 c, float cell, float dens, float seed, vec3 tone, float mixK){
	vec2 g0 = floor(P / cell);
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = g0 + vec2(i, j) + seed;
		if (h12(g + 5.3) > dens) continue;
		vec2 c0 = (g - seed + .25 + .5 * h22(g)) * cell;
		float s = cell * (.26 + .17 * h12(g + 9.1)), an = h12(g + 3.7) * 6.283, el = 1. + .4 * h12(g + 1.3);
		mat2 rot = mat2(cos(an), -sin(an), sin(an), cos(an));
		vec2 d = rot * (P - c0);
		float e = length(d / vec2(s * el, s));
		if (e > 1.4) continue;
		c *= 1. - .22 * smoothstep(1.4, 1.0, e) * step(1., e);
		if (e < 1.) {
			vec2 dir = transpose(rot) * (d / vec2(el * el, 1.)) / s;
			vec3 n = normalize(vec3(dir.x * .8, sqrt(max(1. - e * e, .03)), dir.y * .8));
			float lit = .62 + .6 * dot(n, SUN);
			vec3 pc = tone * lit * (.88 + .24 * h12(g + 11.)) * (.94 + .12 * vn(P / 7.));
			c = mix(c, pc, smoothstep(1., .82, e) * mixK);
		}
	}
	return c;
}
float causticNet(vec2 P, float sc){
	vec2 p = P / sc;
	p += (vec2(fbm(p * .35), fbm(p * .35 + 9.2)) - .5) * 1.5;
	vec2 g0 = floor(p); float f1 = 9., f2 = 9.;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = g0 + vec2(i, j); float d = length(p - g - h22(g));
		if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
	}
	float e = f2 - f1;
	return .32 * exp(-e * e / .004) + .68 * exp(-e * e / .03) - .12 * smoothstep(.1, .5, e);
}
void main(){
	vec2 q = uRect.xy + vUv * uRect.zw;
	vec2 P = q / ${HT} + vec2(1000., 558.);
	float aa = uPx * 1.2;
	float rv = bank(P);
	float ov = outside(P);
	float dv = dock(P);
	float landV = max(max(rv, dv), ov - 140.);

	// ---- pond floor (shore distance from the composition's own bank and dock)
	float dl = -bankNear(P);
	float big = fbm(P / 300.);
	vec3 c = mix(vec3(.40, .60, .55), vec3(.55, .725, .635), smoothstep(20., 340., dl) * (.75 + .25 * big));
	c *= 1. - .1 * smoothstep(.55, 1.15, length((P - vec2(1000., 558.)) / vec2(1000., 558.)));
	c *= .95 + .08 * fbm(P / 45. + 3.);
	c = pebbles(P, c, 150., .9 * smoothstep(140., 15., dl), 57., vec3(.32, .52, .48), .75);
	c = pebbles(P, c, 96., .75 * smoothstep(230., 50., dl), 31., vec3(.38, .58, .53), .85);
	float edgeBand = smoothstep(960., 1080., P.y) + smoothstep(1700., 1880., P.x) * .7 + smoothstep(160., 40., P.y) * smoothstep(1500., 1700., P.x);
	c = pebbles(P, c, 46., .85 * smoothstep(270., 25., dl) + .7 * edgeBand, 0., vec3(.44, .64, .58), .95);
	float caus = causticNet(P, 92.) + .35 * causticNet(P + 37., 58.);
	// the bank's shadow on the floor, longer for taller things
	float sh = 0.;
	for (int k = 1; k <= 5; k++) {
		float t = float(k) * .4, s = 10. + 14. * t;
		sh = max(sh, smoothstep(-s, s, caster(P + vec2(64., -93.) * t)) * (1. - .08 * float(k)));
	}
	c += caus * vec3(.21, .22, .18) * (.6 + .4 * big) * (1. - .8 * sh) * (.45 + .55 * smoothstep(20., 220., dl));
	c *= mix(vec3(1.), uShade, sh * .92);
	c = mix(c, c * vec3(.55, .68, .66), smoothstep(-48., 0., landV) * .75); // the bank's feet under water
	for (int i = 0; i < 2; i++) {
		if (uDock < .5) break;
		vec2 pc = i == 0 ? vec2(${POSTS[0]}., ${POSTS[1]}.) : vec2(${POSTS[3]}., ${POSTS[4]}.);
		float ld = length((P - pc - vec2(26., 3.)) / vec2(46., 21.));
		c = mix(c, vec3(.33, .45, .30) * (.8 + .3 * fbm(P / 6.)) * (.7 + .35 * smoothstep(.0, -.8, (P.y - pc.y) / 21.)), smoothstep(1., .85, ld) * .85);
	}

	// ---- boulders
	vec3 rc;
	{
		vec2 id; float e = split(P, id);
		float h0 = rockH(P), hx = rockH(P + vec2(1.5, 0.)), hy = rockH(P + vec2(0., 1.5));
		vec3 n = normalize(vec3(-(hx - h0) / 1.5, 1., -(hy - h0) / 1.5));
		float lam = dot(n, SUN);
		float hn = clamp(h0 / 62., 0., 1.);
		vec3 stone = vec3(.76, .73, .63) * (.78 + .32 * fbm(P / 24. + id * 3.)) * (.93 + .1 * vn(P / 3.)) * (.9 + .16 * h12(id));
		float m = smoothstep(.58, .68, fbm(P / 38. + id * 5.1) + .34 * hn - .2 + .1 * n.y);
		vec3 moss = mix(vec3(.28, .35, .08), vec3(.62, .66, .22), clamp(fbm(P / 6.) * 1.5 - .25, 0., 1.));
		rc = mix(stone, moss, m);
		rc *= .3 + .82 * max(lam, 0.) + .06 * (1. - n.y);
		rc += vec3(.0, .01, .015) * (1. - max(lam, 0.));
		rc *= mix(.35, 1., smoothstep(0., 14., min(e * 1.15 + 3., rv + 30.)));
		rc = mix(rc, vec3(.2, .26, .2) * (.7 + .5 * max(lam, 0.)), smoothstep(10., 0., rv) * .7);
		float soil = smoothstep(-10., 30., ov - 140.) * (1. - smoothstep(0., 8., rv));
		vec3 ground = mix(vec3(.2, .22, .14), vec3(.36, .42, .14), smoothstep(.45, .7, fbm(P / 30.))) * (.75 + .4 * fbm(P / 6.));
		rc = mix(rc, ground, soil);
	}
	// ---- dock planks and posts
	vec3 kc;
	{
		float k = floor((P.x + 10.) / 57.), u = fract((P.x + 10.) / 57.);
		float tone = h12(vec2(k, 3.));
		float grain = fbm(vec2(P.x * .08, P.y * .005 + k * 7.));
		kc = mix(vec3(.56, .44, .36), vec3(.78, .64, .54), tone) * (.66 + .56 * grain);
		kc *= .92 + .08 * sin(P.x * .8 + grain * 10. + k);
		kc = mix(kc, vec3(dot(kc, vec3(.33))), .15);
		kc *= 1. + .14 * smoothstep(.88, .985, u) - .16 * smoothstep(.14, .03, u);
		float y0 = plankEnd(k, ${DOCK_Y0}.), y1 = plankEnd(k + 40., ${DOCK_Y1}.);
		kc *= mix(.72, 1., smoothstep(0., 7., min(P.y - y0, y1 - P.y)));
		kc = mix(kc, vec3(.11, .2, .18), smoothstep(.035, .0, u) + smoothstep(.985, 1., u));
		for (int i = 0; i < 4; i++) {
			vec2 nl = vec2((k + (i < 2 ? .28 : .72)) * 57. - 10., mod(float(i), 2.) < .5 ? y0 + 14. : y1 - 14.);
			kc = mix(kc, vec3(.22, .21, .2), smoothstep(3.6, 2.4, length(P - nl)));
			kc += vec3(.22) * smoothstep(1.6, .4, length(P - nl - vec2(.8, -.8)));
		}
		for (int i = 0; i < 2; i++) {
			vec3 p = i == 0 ? vec3(${POSTS[0]}., ${POSTS[1]}., ${POSTS[2]}.) : vec3(${POSTS[3]}., ${POSTS[4]}., ${POSTS[5]}.);
			float pd = length(P - p.xy);
			if (pd < p.z + 2.) {
				float rr = pd / p.z;
				vec3 wc = vec3(.62, .49, .37) * (.85 + .15 * sin(rr * 26. + fbm(P / 5.) * 3.));
				wc *= .7 + .45 * clamp(dot(normalize(P - p.xy + .001), vec2(.56, -.83)) * rr, -.6, 1.);
				wc = mix(wc, vec3(.25, .19, .14), smoothstep(.82, 1., rr));
				kc = mix(kc, wc, smoothstep(p.z + 1.5, p.z - 1.5, pd));
			}
		}
	}
	float isDock = smoothstep(-aa, aa, dv);
	float isRock = smoothstep(-aa, aa, max(rv, ov - 140.)) * (1. - isDock);
	vec3 col = mix(mix(c, rc, isRock), kc, isDock);
	gl_FragColor = vec4(lin(col), 1. - max(isDock, isRock));
}`

const FS_PLATE = `
varying vec3 vW; uniform sampler2D tPlate, tShadow; uniform float uK, uDock; uniform vec4 uRect; uniform mat4 uShadowVP; uniform vec3 uShade, uRockT, uDockT; uniform float uSoft, uShadowK;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float plankEnd(float k, float s){ return s + 7. * (h12(vec2(k, s)) - .5); }
float dock(vec2 P){
	float k = floor((P.x + 10.) / 57.);
	float v = min(min(P.y - plankEnd(k, ${DOCK_Y0}.), plankEnd(k + 40., ${DOCK_Y1}.) - P.y), ${DOCK_X1}. - P.x);
	v = max(v, ${POSTS[2]}. - length(P - vec2(${POSTS[0]}., ${POSTS[1]}.)));
	return max(v, ${POSTS[5]}. - length(P - vec2(${POSTS[3]}., ${POSTS[4]}.)));
}
void main() {
	vec2 q = vW.xz * uK;
	vec4 p = texture2D(tPlate, clamp((q - uRect.xy) / uRect.zw, 0.0005, 0.9995));
	vec3 c = p.rgb;
	float dk = smoothstep(-1.5, 1.5, dock(q / ${HT} + vec2(1000., 558.))) * uDock;
	c *= mix(vec3(1.0), uRockT, (1. - p.a) * (1. - dk)) * mix(vec3(1.0), uDockT, dk);
	vec4 sp = uShadowVP * vec4(vW, 1.0);
	float sh = texture(tShadow, sp.xy / sp.w * 0.5 + 0.5, uSoft).r * uShadowK * p.a;
	c *= mix(vec3(1.0), uShade, sh);
	gl_FragColor = vec4(c, 1.0);
}`

const VS_WATER = `
${GLSL_WAVE}
varying vec3 vW;
void main() {
	vec4 w = modelMatrix * vec4(position, 1.0);
	w.y += mfWave(w.xz).x;
	vW = w.xyz;
	gl_Position = projectionMatrix * viewMatrix * w;
}`
const FS_WATER = `
${GLSL_WAVE}
${GLSL_GRADE}
varying vec3 vW;
uniform sampler2D tUnder, tPlate; uniform vec4 uRect; uniform vec2 uRes; uniform float uTime, uRingSpeed, uGlintPow; uniform vec3 uSunDir; uniform vec4 uCamAxes;
uniform float uRipples, uGlints, uCrests, uShimmer; uniform vec3 uWaterT, uCrestC, uSunC;
uniform vec4 uRings[8];
uniform vec4 uBob;
// A dispersive ripple packet, not a drawn circle: a steep leading edge runs out at
// the ring speed, a widening train of weaker crests trails behind it, the
// wavelength opens out as it spreads, and the crests slide back through the
// packet. It only bends and shades the water; it paints no line.
vec3 ringSlope(vec2 p, float t) {
	vec3 acc = vec3(0.0);
	for (int i = 0; i < 8; i++) {
		vec4 R = uRings[i];
		float age = t - R.z;
		if (age < 0.0 || age > 7.0 || R.w <= 0.0) continue;
		vec2 d = p - R.xy; float r = length(d) + 1e-4;
		float front = 0.04 + uRingSpeed * age;
		float x = r - front;
		float xl = max(x, 0.0), xt = min(x, 0.0);
		float lead = exp(-xl * xl / 0.004);
		float trail = exp(-xt * xt / (0.03 + 0.06 * age));
		float k = 38.0 / (1.0 + 0.35 * age);
		float env = lead * trail * R.w * exp(-age * 0.45) / sqrt(0.4 + r * 3.0);
		env *= smoothstep(0.0, 0.06, r);
		float ph = x * k + age * 6.0;
		acc.xy += d / r * (env * sin(ph) * 0.035);
		acc.z += env * cos(ph);
	}
	return acc;
}
// The float sits in the water: the surface climbs its side in a meniscus (bends
// the floor and catches the sun round the ball), with a dark line where it meets it.
vec3 bobField(vec2 p) {
	if (uBob.w <= 0.0) return vec3(0.0);
	vec2 d = p - uBob.xy; float r = length(d) + 1e-4, R = uBob.z;
	float x = max(r - R, 0.0);
	float men = exp(-x / (R * 0.4));
	float contact = exp(-x / (R * 0.12));
	return vec3(-d / r * men * 0.55 * uBob.w, contact * uBob.w);
}
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec2 windSlope(vec2 p, float t) {
	vec2 s = vec2(0.0);
	vec2 d1 = normalize(vec2(1.0, 0.35)), d2 = normalize(vec2(-0.45, 1.0)), d3 = normalize(vec2(0.8, -0.7));
	s += d1 * cos(dot(p, d1) * 5.3 + t * 1.6) * 0.008;
	s += d2 * cos(dot(p, d2) * 7.9 - t * 1.9) * 0.006;
	s += d3 * cos(dot(p, d3) * 11.0 + t * 2.4) * 0.004;
	s += (vec2(n3(vec3(p * 2.6, t * 0.3)), n3(vec3(p * 2.6 + 7.7, t * 0.3))) - 0.5) * 0.02;
	return s;
}
void main() {
	vec2 uv = gl_FragCoord.xy / uRes;
	float water = texture2D(tPlate, clamp((vW.xz - uRect.xy) / uRect.zw, 0.0005, 0.9995)).a;
	vec4 w = mfWave(vW.xz);
	vec3 rs = ringSlope(vW.xz, uTime);
	vec3 bf = bobField(vW.xz);
	rs.xy += bf.xy;
	vec2 slope = (w.yz + rs.xy + windSlope(vW.xz, uTime) * uShimmer) * water;
	vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
	vec3 V = normalize(cameraPosition - vW);
	vec2 off = vec2(dot(slope, uCamAxes.xy), dot(slope, uCamAxes.zw)) * 0.07 * uRipples;
	vec3 col = texture2D(tUnder, clamp(uv + off, vec2(0.001), vec2(0.999))).rgb;
	col *= mix(vec3(1.0), uWaterT, water);
	col *= 1.0 + clamp(dot(w.yz + rs.xy, vec2(-0.55, 0.64)) * 0.8, -0.16, 0.16) * water;
	col *= 1.0 + clamp(rs.z * 0.05, -0.05, 0.05) * water;
	col *= 1.0 - 0.28 * bf.z * water;
	vec3 H = normalize(uSunDir + V);
	col += uSunC * pow(max(dot(n, H), 0.0), uGlintPow / (0.6 + 0.4 * uGlints)) * 2.2 * uGlints * water;
	// only steep, sharply curved wave tops catch a soft sheen; gentle rings stay clear
	float crest = smoothstep(0.3, 0.75, length(w.yz)) * smoothstep(-0.002, -0.012, w.w);
	col = mix(col, uCrestC, clamp(crest * 0.3 * uCrests, 0.0, 1.0) * water);
	gl_FragColor = vec4(mfGrade(col), 1.0);
	#include <colorspace_fragment>
}`

// Koi skin, drawn on each koi's 40 x 11 strip: s runs head (0) to tail (1),
// v across (-1..1 of the strip's half-width). Fins sit outside the body.
const VS_FISH = `
attribute float aW; attribute vec2 aSide;
varying vec2 vF; varying float vBW; varying vec2 vSide;
void main(){ vF = uv; vBW = aW; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FS_FISH = `
varying vec2 vF; varying float vBW; varying vec2 vSide;
uniform float uKind, uSeed, uLen, uPecW, uFlap; uniform vec3 uTint, uHead; uniform vec4 uRed[4], uBlk[5];
const vec3 SUN = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
${GLSL_NOISE}
// distance (in patch radii) to the nearest of a koi's patches
float patchesR(float s, float l){ float d = 9.; for (int i = 0; i < 4; i++) { vec4 p = uRed[i]; if (p.z > 0.) d = min(d, length(vec2((s - p.x) / p.z, (l - p.y) / p.w))); } return d; }
float patchesK(float s, float l){ float d = 9.; for (int i = 0; i < 5; i++) { vec4 p = uBlk[i]; if (p.z > 0.) d = min(d, length(vec2((s - p.x) / p.z, (l - p.y) / p.w))); } return d; }
// a fin: a tapered capsule from root to tip, round at the tip
float finD(vec2 p, vec2 root, float ang, float len, float r0, float r1, out float t, out float across){
	vec2 dir = vec2(cos(ang), sin(ang)), d = p - root;
	t = clamp(dot(d, dir) / len, 0., 1.);
	across = dot(d, vec2(-dir.y, dir.x));
	return length(d - dir * t * len) - mix(r0, r1, t);
}
// head half-width (px) against distance from the tip of the snout
float headOutline(float x){
	float X[12] = float[](0., 2., 4., 6., 8., 10., 13., 16., 20., 25., 30., 40.);
	float Y[12] = float[](6., 9.5, 11.3, 12.4, 13., 13.4, 15.4, 16.8, 17.9, 19.7, 20.9, 23.2);
	for (int i = 1; i < 12; i++) if (x <= X[i]) return mix(Y[i - 1], Y[i], smoothstep(X[i - 1], X[i], x));
	return Y[11];
}
// two smooth octaves: koi patches have round, clean edges
float patchN(vec2 q){ return vn(q) * .68 + vn(q * 2.1 + 9.3) * .32; }
void main(){
	float L = uLen, s = vF.x, x = s * L, y = vF.y * ${FISH_HW}.;
	float ay = abs(y), sg = y < 0. ? -1. : 1.;
	// the joints carry the body's width; the head is blunt: the nose rounds out
	// to 13 px, holds there, then the head swells to the gills
	float headW = headOutline(x);
	float bw = x < 40. ? headW : vBW * ${FISH_HW}.;
	bw = max(bw, .05);
	float aa = max(fwidth(y), .5);
	float body = smoothstep(bw + aa, bw - aa, ay) * smoothstep(.835, .81, s);
	int k = int(uKind + .5);
	bool gold = k == 3 || k == 6, plat = k == 7, showa = k == 4 || k == 8;

	// ---- fins
	float t1, c1, t2, c2;
	float pecD = finD(vec2(x, ay), vec2(.215 * L, uPecW * .72), 1.12 + uFlap * sg, .115 * L, 3.5, 14., t1, c1);
	float pelD = finD(vec2(x, ay), vec2(.49 * L, vBW * ${FISH_HW}. * .8), .82 + uFlap * sg * .5, .04 * L, 1.5, 4., t2, c2);
	float pec = smoothstep(aa, -aa, pecD), pel = smoothstep(aa, -aa, pelD);
	float tt = (s - .8) / .2;
	float span = mix(4., 13.5, smoothstep(0., 1., tt));
	float fork = 1. - .075 * (1. - clamp(ay / 13.5, 0., 1.));
	float tail = step(.8, s) * smoothstep(span + aa, span - aa, ay) * smoothstep(fork, fork - .015, s);
	float barb = 0.;
	for (int i = 0; i < 2; i++) {
		float fi = float(i);
		vec2 a0 = vec2(2. + fi * 3., 6. + fi), a1 = vec2(7. + fi * 5., 11. + fi * 3.);
		vec2 pa = vec2(x, ay) - a0, ba = a1 - a0;
		float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
		barb = max(barb, smoothstep(.75, .2, length(pa - ba * h)) * (1. - h * .6));
	}
	barb *= step(x, 14.);
	float finA = max(max(max(pec, pel), tail), barb * .7);
	// faint rays and translucent edges; the pectorals are near opaque
	float rays = .94 + .06 * cos(atan(c1, t1 * .115 * L + 6.) * 40.);
	float raysT = .93 + .07 * cos(ay * 1.2 - tt * 3.);
	vec3 finW = vec3(.95, .93, .92);
	vec3 finC = gold ? vec3(.97, .8, .42) : plat ? vec3(.93, .92, .93) : finW;
	float shadeF = .82 + .2 * dot(normalize(vec3(-vSide.x * sg * .5, 1., -vSide.y * sg * .5)), SUN);
	vec3 pecC = finC * rays * shadeF;
	if (k == 1) pecC = mix(pecC, vec3(.14), smoothstep(.03, .0, abs(fract(t1 * 2.2 + .3) - .5) - .07) * step(.3, t1) * .8);
	if (showa) pecC = mix(pecC, vec3(.08), smoothstep(.55, .2, t1) * .92);
	vec3 tailC = finC * raysT * shadeF;
	float finAlpha = max(max(pec * mix(.95, .78, smoothstep(.6, 1., t1)), barb * .7), max(pel * .85, tail * mix(.85, .62, tt)));
	vec3 finCol = pec > .01 ? pecC : tail > .01 ? tailC : barb > .01 ? vec3(.86, .8, .76) * shadeF : finC * shadeF;

	// ---- body colour
	float lat = clamp(ay / bw, 0., 1.);
	vec2 q = vec2(s * 6.8, vF.y * 74. / 26.) + uSeed * 17.;
	// scales: a diagonal lattice of overlapping round scales; each shows a
	// crescent with a darker rim at its back edge
	vec2 sq = vec2(x + y, x - y) * .7071 / 3.6;
	vec2 sf = fract(sq);
	float sr = length(sf);
	float net = smoothstep(.82, .97, sr) * (1. - smoothstep(1.05, 1.2, sr));
	float scaleShade = 1. - clamp(sr, 0., 1.);
	float sfade = min(1., .6 / max(fwidth(sq.x), .001));
	net *= sfade;
	float gill = .135 * L + 5. * lat * lat;
	float onScales = smoothstep(gill, gill + 5., x) * smoothstep(.82, .74, s) * smoothstep(.98, .7, lat);
	float scal = (.04 * (scaleShade - .5) - .04 * net) * sfade;
	vec3 W = vec3(.96, .92, .9), R = vec3(.95, .26, .19), O = vec3(.88, .5, .21), K = vec3(.11, .1, .11);
	vec3 G = vec3(.98, .79, .32), S = vec3(.88, .86, .87);
	float side2 = lat * lat;
	float n1 = patchN(q), n2 = patchN(q * 1.15 + 31.), n3 = patchN(q * .9 + 57.);
	float latS = clamp(y / bw, -1.2, 1.2);
	float warp = (patchN(q * 1.05) - .5) * .5 + (patchN(q * 2.6 + 5.) - .5) * .18;
	float hwarp = (patchN(q * 1.9 + 3.) - .5) * .45 + (patchN(q * 4.3) - .5) * .12;
	float headSpot = uHead.y > 0. ? smoothstep(1.03, .97, length(vec2((s - uHead.x) / uHead.y, latS / uHead.z)) + hwarp) : 0.;
	float onBody = smoothstep(.04, .07, s) * smoothstep(.8, .74, s);
	// patch edges follow the scales a little, so they come out gently scalloped
	float dR = patchesR(s, latS) + warp - scal * 1.2, dK = patchesK(s, latS) + warp * 1.1 - scal * 1.2;
	float red = smoothstep(1.03, .97, dR) * onBody;
	float blk = smoothstep(1.03, .97, dK) * onBody;
	vec3 col = W; float metal = 0., netK = .05;
	if (k == 0 || k == 5) { red = max(red, headSpot); col = mix(W, R, red); netK = mix(.03, .14, red); }
	else if (k == 1) { red = max(red, headSpot); col = mix(W, R, red); col = mix(col, K, blk * .97); netK = mix(.03, .14, max(red, blk)); }
	else if (k == 2) {
		red = max(red, headSpot); col = mix(W, mix(O, R, smoothstep(.4, .7, n3)), red);
		col = mix(W, R, headSpot); col = mix(col, mix(O, R, smoothstep(.45, .75, n3) * .5), smoothstep(1.03, .97, dR) * onBody);
		col = mix(col, K, blk * .95); netK = mix(.03, .22, red);
	}
	else if (gold) { col = (k == 3 ? G : mix(G, vec3(.97, .64, .2), .55)) * (.94 + .1 * n3); metal = 1.; netK = .16; }
	else if (plat) { col = S * (.96 + .06 * n3); metal = 1.; netK = .15; }
	else {
		// showa: black ground broken by red and white
		red = max(red, headSpot);
		col = mix(W, R, red); col = mix(col, K, blk * .96); netK = mix(.04, .14, max(red, blk));
	}
	col *= 1. + (scal * 1.4 - net * netK) * onScales;
	// the round body under the sun, grey in the shade, a glossy streak along the back
	float c = clamp(y / bw, -1., 1.), nz = sqrt(max(1. - c * c, 0.));
	vec3 n = normalize(vec3(vSide.x * c, nz, vSide.y * c));
	float lam = max(dot(n, SUN), 0.);
	col *= .5 + .6 * lam;
	col += vec3(-.01, .0, .02) * (1. - lam);
	col *= mix(1., .7, smoothstep(.6, 1., lat));
	vec3 Hh = normalize(SUN + vec3(0., 1., 0.));
	float sp = pow(max(dot(n, Hh), 0.), 34. + 30. * metal);
	col += vec3(1., .98, .95) * sp * (.16 + .3 * metal) * (1. - .5 * net * onScales);
	if (metal > 0.) col += vec3(1., .96, .82) * .28 * smoothstep(.22, .03, s) * nz * nz;
	// the face: a lit forehead, a greyer nose, a pale lip and the gill cover's edge
	col *= mix(.8, 1., smoothstep(0., 10., x));
	col += vec3(.09, .09, .085) * exp(-pow((x - 22.) / 15., 2.) - pow(y / 7., 2.)) * (.4 + .6 * lam);
	col = mix(col, vec3(.93, .8, .78), smoothstep(2.6, .3, x) * smoothstep(1., .4, lat) * .55);
	col *= 1. - .14 * smoothstep(1.5, .3, abs(x - gill)) * smoothstep(.3, .6, lat) * step(lat, .97);
	if (metal > 0.) col += vec3(1., .97, .85) * .3 * exp(-pow((x - 20.) / 13., 2.) - pow(y / 8., 2.));
	// eyes at the edge of the head: a dark pupil in a pale, raised ring
	vec2 ep = vec2(x - 20., ay - headW * .86);
	float er = length(ep);
	vec3 ringC = vec3(.95, .94, .92) * (.55 + .55 * lam);
	col = mix(col, ringC, smoothstep(3.6, 2.9, er) * .9);
	col = mix(col, col * .55, smoothstep(.5, 0., abs(er - 3.5)) * .45);
	col = mix(col, vec3(.06, .05, .06), smoothstep(2.1, 1.5, er));
	col += vec3(.55) * smoothstep(.7, .2, length(ep - vec2(.5, -.6 * sg)));
	// the folded dorsal fin lies along the back, a pale strip with a dark edge
	float dors = smoothstep(.36, .42, s) * smoothstep(.72, .64, s);
	float dy = y - 3.;
	col = mix(col, finC * (.85 + .2 * lam), smoothstep(2.2, 1.2, abs(dy)) * dors * .6);
	col = mix(col, vec3(.3, .3, .31), smoothstep(1.1, .3, abs(dy - 2.2)) * dors * .75);
	vec3 outC = mix(finCol, col, body);
	// a third of a unit of water over the koi veils them a little toward its colour
	outC = mix(outC, vec3(.62, .8, .72), .08);
	float a = max(body, finAlpha);
#ifdef CASTER
	if (a < .5) discard;
	gl_FragColor = vec4(.88);
#else
	if (a < .01) discard;
	gl_FragColor = vec4(lin(outC) * uTint, a);
#endif
}`

// Lily pads, lotus flowers and maple leaves on their quads.
const VS_FLOAT = `
${GLSL_WAVE}
uniform float uLift;
varying vec2 vUv; varying float vShade;
void main() {
	vUv = uv;
	vec4 w = modelMatrix * vec4(position, 1.0);
	vec4 wv = mfWave(w.xz);
	w.y = wv.x + uLift;
	vShade = 1.0 + clamp(dot(wv.yz, vec2(-0.55, 0.64)) * 0.9, -0.15, 0.15);
	gl_Position = projectionMatrix * viewMatrix * w;
}`
const GLSL_FLOATS = `
const vec3 SUN = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
${GLSL_NOISE}
// p: the quad in units of the item's radius, y down the screen.
// Lily pad: a waxy disc with a slit or a wedge cut to the centre, fine radial
// veins, a cupped face and an upturned rim with a thin brown edge.
vec4 pad(vec2 p, float seed){
	p /= .93;
	float rr = length(p), a = atan(p.y, p.x);
	float notch = seed * 6.283;
	float da = atan(sin(a - notch), cos(a - notch));
	float nw = mix(.035, .3, h12(vec2(seed, 1.7)));
	float R = 1. + .012 * sin(a * 5. + seed * 30.) + .008 * sin(a * 11. + seed * 7.) + .005 * sin(a * 23. + seed);
	float aa = fwidth(rr) * 1.2;
	float cut = (abs(da) - nw) * rr - .006;
	float m = smoothstep(R, R - aa, rr) * max(smoothstep(-aa, aa, cut), smoothstep(.07, .04, rr));
	vec2 dir = p / max(rr, 1e-3);
	// the face dips a little to the centre; the last tenth turns up
	float lip = smoothstep(R - .12, R - .01, rr);
	float slope = .4 * rr + 1.4 * lip;
	float wav = fbm(p * 2.2 + seed * 13.) - .5;
	vec3 n = normalize(vec3(-dir.x * slope + wav * .25, 1., -dir.y * slope + wav * .2));
	float lam = dot(n, SUN);
	vec3 c = mix(vec3(.62, .71, .40), vec3(.49, .62, .33), smoothstep(.05, .85, rr));
	c *= .86 + .28 * fbm(p * 2.8 + seed * 20.);
	c = mix(c, vec3(.62, .56, .42), smoothstep(.6, 1., rr) * (.2 + .4 * fbm(p * 3.1 + seed * 5.)));
	// veins: many fine ones, every sixth a little stronger
	float va = (a + .07 * sin(rr * 5. + seed * 11.) + .02 * sin(a * 7.)) * 40. / 6.2832;
	float vd = abs(fract(va + .5) - .5), vw = max(fwidth(va), .001);
	float vein = smoothstep(vw * 1.5 + .07, .0, vd) * min(1., .2 / vw) * smoothstep(.06, .2, rr) * smoothstep(1., .75, rr);
	float strong = mod(floor(va + .5), 4.) < .5 ? 1.5 : 1.;
	c += vein * strong * vec3(.05, .055, .025) * (.6 + .8 * vn(vec2(floor(va + .5), seed * 40.)));
	c = mix(c, vec3(.82, .76, .32), smoothstep(.05, .015, rr));
	c *= .52 + .66 * lam;
	c += vec3(.05, .05, .03) * pow(max(dot(n, normalize(SUN + vec3(0., 1., 0.))), 0.), 30.);
	// the thin edge, darker where the rim faces away from the sun
	float rim = smoothstep(R - .04, R - .012, rr);
	c = mix(c, mix(vec3(.27, .23, .16), vec3(.72, .64, .48), smoothstep(-.1, .9, dot(dir, vec2(.56, -.83)))), rim * .9);
	c = mix(c, c * .7, smoothstep(.02, .0, cut) * step(.07, rr));
	return vec4(c, m);
}
// Water lily: four rings of cupped, pointed petals round a stamen disc.
vec4 lotus(vec2 p, float seed){
	float rr = length(p), a0 = atan(p.y, p.x) + seed * 6.2832;
	// the flower's own shadow on the pad below
	vec4 o = vec4(0., .02, 0., smoothstep(1., .55, length((p - vec2(-.11, .15)) / .82)) * .65);
	for (int l = 0; l < 4; l++) {
		float fl = float(l), np = l == 3 ? 6. : 8.;
		float len = .86 - fl * .15, wid = (l == 0 ? .29 : .33) - fl * .015, base = .04;
		float off = mod(fl, 2.) * .5 + fl * .07;
		float k = floor(a0 * np / 6.2832 - off + .5);
		vec3 tone = mix(vec3(.99, .86, .93), vec3(.95, .45, .66), pow(fl / 3., .8));
		for (int j = 0; j < 3; j++) {
			float idx = k + (j == 0 ? -1. : j == 1 ? 1. : 0.); // the nearest petal last, on top
			float phi = (idx + off) * 6.2832 / np + (h12(vec2(idx, fl + seed)) - .5) * .14;
			float plen = len * (.9 + .14 * h12(vec2(idx + 3., fl + seed)));
			float da = a0 - phi, u = rr * cos(da), v = rr * sin(da);
			float t = (u - base) / (plen - base);
			float tc = clamp(t, 0., 1.);
			float w = wid * plen * pow(max(sin(3.1416 * pow(tc, .8)), 0.), .72);
			float aa = fwidth(v) * 1.2 + .004;
			float pm = smoothstep(w + aa, w - aa, abs(v)) * step(0., t) * step(t, 1.);
			if (pm <= 0.) continue;
			float e = clamp(v / max(w, 1e-3), -1., 1.);
			// a cupped petal: its sides rise, its tip lifts
			vec2 rad = vec2(cos(phi), sin(phi)), tan2 = vec2(-rad.y, rad.x);
			vec2 g = -tan2 * e * abs(e) * .3 - rad * (t - .5) * .35;
			vec3 n = normalize(vec3(-g.x, 1., -g.y));
			vec3 c = tone * (.62 + .45 * dot(n, SUN));
			c = mix(c, c * vec3(.9, .72, .84), smoothstep(.35, .0, t) * .6);
			c = mix(c, c * vec3(.92, .8, .9), smoothstep(.65, 1., t) * .4);
			c = mix(c, vec3(1., .94, .97), smoothstep(.3, .0, abs(e)) * smoothstep(.2, .7, t) * .18);
			c *= 1. - .18 * smoothstep(.82, 1., abs(e));
			c = mix(c, vec3(1., .93, .96), smoothstep(.06, .0, abs(e)) * smoothstep(.15, .5, t) * smoothstep(.95, .6, t) * .15);
			c *= 1. - .22 * smoothstep(len * .6, len * .38, rr) * step(fl, 2.5);
			o = vec4(mix(o.rgb, c, pm), max(o.a, pm));
		}
	}
	// stamens: orange heart, a ring of fine yellow filaments with darker anthers
	float sr = .2;
	if (rr < sr + .02) {
		float fil = .5 + .5 * cos(a0 * 46. + rr * 30.);
		vec3 sc = mix(vec3(.95, .38, .08), vec3(1., .78, .22), smoothstep(.04, .2, rr));
		sc *= .86 + .2 * fil;
		sc = mix(sc, vec3(1., .95, .55), smoothstep(.55, .9, vn(p * 70.)) * smoothstep(.12, .26, rr) * .6);
		sc *= .85 + .2 * smoothstep(sr, .03, rr) * (.75 + .25 * dot(normalize(p + 1e-4), vec2(.56, -.83)));
		float sm = smoothstep(sr + .012, sr - .012, rr + .012 * sin(a0 * 46.));
		o = vec4(mix(o.rgb, sc, sm), max(o.a, sm));
	}
	return o;
}
// Japanese maple leaf. Round its outline the edge climbs steeply to each lobe's
// tip and runs back down to the next notch (notches at .37 of the radius); seven
// lobes share 300 degrees and the stalk sits in the gap. Each lobe is creased
// along its midrib and toothed along its edge.
vec4 leaf(vec2 p, float seed){
	float an = seed * 6.2832;
	p = mat2(cos(an), -sin(an), sin(an), cos(an)) * p * .86;
	p.y -= .07;
	float r = length(p), a = atan(p.x, -p.y);
	const float SEC = .87, SP = .34, RS = .37;
	float k = clamp(floor(a / SEC + 3.5), 0., 6.);
	float s = (a - (k - 3.) * SEC) / SEC + .5;
	float L = (k == 3. ? 1. : k == 2. || k == 4. ? .86 : k == 1. || k == 5. ? .74 : .6) * (.94 + .1 * h12(vec2(k, seed)));
	float edge = s < SP ? RS + (L - RS) * pow(clamp(s / SP, 0., 1.), 1.6) : L - (L - RS) * clamp((s - SP) / (1. - SP), 0., 1.);
	edge = s < 0. || s > 1. ? RS * .9 : edge;
	edge *= 1. + .03 * (fract(s * 15.) - .5) * smoothstep(RS, RS + .2, r);
	float aa = fwidth(r) * 1.3 + .002;
	float mask = smoothstep(edge + aa, edge - aa, r);
	float tipA = (k - 3.) * SEC + (SP - .5) * SEC;
	float off = r * sin(a - tipA);
	float stemA = abs(abs(a) - 3.1416);
	float stem = smoothstep(.022 + aa, .022 - aa, r * sin(stemA)) * step(cos(stemA), 2.) * step(RS * .8, r) * step(r, .58) * step(2.6, abs(a));
	vec3 c = mix(vec3(.9, .42, .31), vec3(.8, .27, .21), smoothstep(.15, .85, r / L));
	c *= (.9 + .16 * fbm(p * 6. + seed * 9.)) * (.95 + .08 * vn(p * 80.));
	// creased along the midrib: the half facing the sun is lighter
	vec2 tip = vec2(sin(tipA), -cos(tipA)), perp = vec2(-tip.y, tip.x);
	float tilt = sign(off) * smoothstep(.0, .06, abs(off)) * .3;
	vec3 n = normalize(vec3(-perp.x * tilt, 1., -perp.y * tilt));
	c *= .62 + .52 * dot(n, SUN);
	c *= 1. - .22 * smoothstep(.012, .0, abs(off)) * smoothstep(.1, .2, r) * smoothstep(L, L * .7, r);
	c *= 1. - .18 * smoothstep(edge - .06, edge, r);
	c = mix(c, vec3(.6, .24, .16), stem);
	return vec4(c, max(mask, stem));
}`
const FS_FLOAT = `
${GLSL_GRADE}
${GLSL_FLOATS}
uniform float uKind, uSeed; uniform vec3 uTint; varying vec2 vUv; varying float vShade;
void main() {
	vec2 p = vec2(vUv.x * 2. - 1., (1. - vUv.y) * 2. - 1.) * 1.12;
	vec4 c = uKind < .5 ? pad(p, uSeed) : uKind < 1.5 ? lotus(p, uSeed) : leaf(p, uSeed);
	if (c.a < 0.01) discard;
	gl_FragColor = vec4(mfGrade(lin(c.rgb) * uTint * vShade), c.a);
	#include <colorspace_fragment>
}`
const FS_FLOAT_CAST = `
${GLSL_FLOATS}
uniform float uKind, uSeed; varying vec2 vUv;
void main() {
	vec2 p = vec2(vUv.x * 2. - 1., (1. - vUv.y) * 2. - 1.) * 1.12;
	float a = uKind < .5 ? pad(p, uSeed).a : uKind < 1.5 ? lotus(p, uSeed).a : leaf(p, uSeed).a;
	if (a < 0.5) discard;
	gl_FragColor = vec4(0.88);
}`

// The angler, his hat, hands, rod and float. Coordinates in plate pixels.
const GLSL_MAN = `
const vec3 SUN = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
${GLSL_NOISE}
float sdCap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float sdEll(vec2 p, vec2 c, vec2 r){ vec2 d = (p - c) / r; return (length(d) - 1.) * min(r.x, r.y); }
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float legs(vec2 P){
	float d = sdCap(P, vec2(272., 466.), vec2(372., 466.), 27.);
	d = smin(d, sdCap(P, vec2(272., 624.), vec2(372., 622.), 27.), 14.);
	d = smin(d, sdCap(P, vec2(372., 474.), vec2(330., 590.), 22.), 10.);
	d = smin(d, sdCap(P, vec2(372., 616.), vec2(332., 508.), 22.), 10.);
	return d;
}
float torso(vec2 P){ return smin(sdEll(P, vec2(218., 545.), vec2(56., 90.)), sdEll(P, vec2(262., 545.), vec2(44., 70.)), 26.); }
float arms(vec2 P){ return min(sdCap(P, vec2(250., 470.), vec2(338., 532.), 19.), sdCap(P, vec2(250., 620.), vec2(338., 574.), 19.)); }
float feet(vec2 P){ return min(sdEll(P, vec2(402., 492.), vec2(19., 11.)), sdEll(P, vec2(402., 630.), vec2(19., 11.))); }
float figure(vec2 P){ return min(min(min(legs(P), torso(P)), arms(P)), feet(P)); }
vec3 cloth(vec2 P, float d, vec3 base){
	float e = clamp(-d / 22., 0., 1.);
	vec2 g = vec2(dFdx(d), dFdy(d));
	vec2 gn = length(g) > 1e-4 ? normalize(g) : vec2(0.);
	vec3 n = normalize(vec3(gn * (1. - e) * 1.2, .6 + e).xzy);
	float lam = max(dot(n, SUN), 0.);
	float fold = fbm(P / vec2(26., 9.)) - .5;
	return base * (.45 + .7 * lam) * (1. + .3 * fold);
}
`
const FS_MAN = `
${GLSL_GRADE}
${GLSL_MAN}
uniform vec3 uTint; uniform float uFade; varying vec2 vUv;
void main(){
	vec2 P = vec2(mix(${MAN.x0}., ${MAN.x1}., vUv.x), mix(${MAN.y1}., ${MAN.y0}., vUv.y));
	vec2 so = vec2(-34., 50.);
	float shF = smoothstep(20., -16., figure(P - so));
	float shH = smoothstep(18., -18., length(P - vec2(${HAT.c[0]}., ${HAT.c[1]}.) - so * 1.45) - ${HAT.r}.);
	vec4 o = vec4(.02, .03, .04, max(shF * .42, shH * .5));
	float dl = legs(P), dt = torso(P), da = arms(P), df = feet(P);
	float aa = 1.2;
	vec3 blue = vec3(.24, .33, .56), dblue = vec3(.19, .27, .47), skin = vec3(.86, .64, .5);
	if (df < aa) { vec3 c = cloth(P, df, skin); o = mix(o, vec4(c, 1.), smoothstep(aa, -aa, df)); }
	if (dl < aa) { vec3 c = cloth(P, dl, dblue); o = mix(o, vec4(c, 1.), smoothstep(aa, -aa, dl)); }
	if (dt < aa) { vec3 c = cloth(P, dt, blue); o = mix(o, vec4(c, 1.), smoothstep(aa, -aa, dt)); }
	if (da < aa) { vec3 c = cloth(P, da, blue * 1.05); o = mix(o, vec4(c, 1.), smoothstep(aa, -aa, da)); }
	// hat shadow on the figure
	o.rgb *= 1. - .45 * shH * step(.5, o.a);
	o.a *= uFade;
	if (o.a < .01) discard;
	gl_FragColor = vec4(mfGrade(lin(o.rgb) * uTint), o.a);
	#include <colorspace_fragment>
}`
const FS_HAT = `
${GLSL_GRADE}
${GLSL_MAN}
uniform vec3 uTint; uniform float uAng; varying vec2 vUv;
void main(){
	vec2 p = (vUv * 2. - 1.) * vec2(1., -1.) * 1.03;
	float rr = length(p), a = atan(p.y, p.x);
	float aa = fwidth(rr) * 1.3;
	float m = smoothstep(1., 1. - aa, rr);
	if (m < .01) discard;
	vec2 pw = mat2(cos(uAng), -sin(uAng), sin(uAng), cos(uAng)) * p;
	vec3 n = normalize(vec3(pw / max(rr, 1e-3) * .55 * smoothstep(0., .06, rr), 1.).xzy);
	float lam = max(dot(n, SUN), 0.);
	vec3 c = mix(vec3(.84, .73, .52), vec3(.94, .86, .66), vn(vec2(a * 30., rr * 5.)));
	float ring = smoothstep(.0, .2, abs(fract(rr * 13.) - .5));
	float strand = .93 + .07 * cos(a * 130. + rr * 14.);
	c *= (.9 + .1 * ring) * strand;
	c *= .5 + .62 * lam;
	c = mix(c, c * .62, smoothstep(.9, .97, rr));
	c = mix(c, vec3(.45, .36, .25), smoothstep(.975, .995, rr));
	c *= 1. - .3 * smoothstep(.05, .0, rr);
	gl_FragColor = vec4(mfGrade(lin(c) * uTint), m);
	#include <colorspace_fragment>
}`
const FS_HANDS = `
${GLSL_GRADE}
${GLSL_MAN}
uniform vec3 uTint; varying vec2 vUv;
void main(){
	vec2 P = vec2(mix(${HANDS.x0}., ${HANDS.x1}., vUv.x), mix(${HANDS.y1}., ${HANDS.y0}., vUv.y));
	float d = min(sdEll(P, vec2(362., 549.), vec2(15., 11.)), sdEll(P, vec2(375., 566.), vec2(15., 11.)));
	d = smin(d, sdCap(P, vec2(352., 545.), vec2(345., 538.), 7.), 4.);
	float m = smoothstep(1., -1., d);
	if (m < .01) discard;
	vec3 c = cloth(P, d, vec3(.87, .65, .5));
	c *= 1. - .25 * smoothstep(1.5, 0., abs(sdEll(P, vec2(375., 566.), vec2(15., 11.)))) * step(0., sdEll(P, vec2(375., 566.), vec2(15., 11.)) + 1.);
	gl_FragColor = vec4(mfGrade(lin(c) * uTint), m);
	#include <colorspace_fragment>
}`
const FS_ROD = `
${GLSL_GRADE}
${GLSL_NOISE}
uniform vec3 uTint; varying vec2 vUv;
void main(){
	float u = vUv.x, v = vUv.y * 2. - 1.;
	float hw = mix(.95, .38, u);
	float aa = fwidth(v) * 1.2;
	float m = smoothstep(hw, hw - aa, abs(v));
	if (m < .01) discard;
	vec3 c = mix(vec3(.80, .66, .42), vec3(.88, .76, .52), vn(vec2(u * 300., v * 2.)));
	float node = fract(u / .075);
	c *= 1. - .3 * smoothstep(.44, .49, abs(node - .5));
	c *= .72 + .4 * smoothstep(-1., .4, -v / hw);
	c = mix(c, vec3(.32, .22, .15) * (.8 + .4 * fract(u * 180.)), step(u, .085));
	gl_FragColor = vec4(mfGrade(lin(c) * uTint), m);
	#include <colorspace_fragment>
}`
const FS_BOB = `
${GLSL_GRADE}
uniform vec3 uTint; uniform float uFade, uGraded; varying vec2 vUv;
void main(){
	vec2 p = (vUv * 2. - 1.) * vec2(1., -1.);
	float rr = length(p);
	float aa = fwidth(rr) * 1.3;
	float m = smoothstep(.9, .9 - aa, rr) * uFade;
	if (m < .01) discard;
	vec3 n = normalize(vec3(p.x, sqrt(max(.81 - rr * rr, 0.)), p.y));
	vec3 c = mix(vec3(.96, .42, .1), vec3(1., .78, .32), smoothstep(.4, -.7, p.y - .4 * p.x));
	c *= .55 + .55 * max(dot(n, normalize(vec3(.509, 1., -.747))), 0.);
	c += vec3(.5) * smoothstep(.22, .05, length(p - vec2(.3, -.35)));
	vec3 o = pow(c, vec3(2.2)) * uTint;
	gl_FragColor = vec4(uGraded > .5 ? mfGrade(o) : o, m);
	#include <colorspace_fragment>
}`

/* ------------------------------ engine ----------------------------- */




function runPond(canvas, root, cfgRef, onReady, onLost) {
	const cfg = () => cfgRef.current
	const t = CAM_H, n = FLOOR_Y, i = FW, e = FH
	let seed = 20261013
	const rand = () => {
		seed = (seed + 1831565813) | 0
		let r = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
		return ((r ^ (r >>> 14)) >>> 0) / 4294967296
	}
	let renderer
	try {
		renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power", preserveDrawingBuffer: false })
	} catch {
		return { stop: () => {}, apply: () => {} }
	}
	renderer.toneMapping = THREE.NoToneMapping
	const scene = new THREE.Scene()
	const cam = new THREE.PerspectiveCamera(30, 16 / 9, 2, 200)
	cam.position.set(0, t, 0)
	cam.up.set(0, 0, -1)
	cam.lookAt(0, 0, 0)
	const L_UNDER = 1, L_TOP = 2, L_CAST = 3
	const disposables = []
	const keep = (x) => (disposables.push(x), x)
	const color = (s, c = new THREE.Color()) => {
		const m = /^rgba?\(([^)]+)\)/i.exec(s)
		if (!m) return c.set(s)
		const [r, g, b] = m[1].split(",").map(parseFloat)
		return c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
	}
	const grade = { uExposure: { value: 1 }, uWarmth: { value: 0 }, uSat: { value: 1 } }
	let time = 0, acc = 0, nextDrip = 2.5, raf = 0, running = false, visible = true, externalPaused = false, last = 0, prevDraw = 0, ready = false, slow = false

	// ---- land: a distance field to the bank (water-line units) for steering;
	// rebuilt, with the wave grid's dry cells, when the dock is shown or hidden
	let dockOn = cfg().shore.dock
	const wet = (x, z) => waterAt(x, z, dockOn)
	const dist = (() => {
		const cell = 0.05, nx = Math.ceil(i / cell), nz = Math.ceil(e / cell)
		return { cell, nx, nz, d: new Float32Array(nx * nz) }
	})()
	function mapDistance() {
		const { cell, nx, nz, d } = dist, BIG = 1e6
		for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) d[z * nx + x] = wet(-i / 2 + (x + 0.5) * cell, -e / 2 + (z + 0.5) * cell) < 0.5 ? 0 : BIG
		const O = 1, G = Math.SQRT2
		for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
			let j = d[z * nx + x]
			if (x > 0) j = Math.min(j, d[z * nx + x - 1] + O)
			if (z > 0) {
				j = Math.min(j, d[(z - 1) * nx + x] + O)
				if (x > 0) j = Math.min(j, d[(z - 1) * nx + x - 1] + G)
				if (x < nx - 1) j = Math.min(j, d[(z - 1) * nx + x + 1] + G)
			}
			d[z * nx + x] = j
		}
		for (let z = nz - 1; z >= 0; z--) for (let x = nx - 1; x >= 0; x--) {
			let j = d[z * nx + x]
			if (x < nx - 1) j = Math.min(j, d[z * nx + x + 1] + O)
			if (z < nz - 1) {
				j = Math.min(j, d[(z + 1) * nx + x] + O)
				if (x < nx - 1) j = Math.min(j, d[(z + 1) * nx + x + 1] + G)
				if (x > 0) j = Math.min(j, d[(z + 1) * nx + x - 1] + G)
			}
			d[z * nx + x] = j
		}
	}
	mapDistance()
	const D = (x, z) => {
		const gx = Math.floor((x + i / 2) / dist.cell), gz = Math.floor((z + e / 2) / dist.cell)
		return gx < 0 || gz < 0 || gx >= dist.nx || gz >= dist.nz ? 0 : dist.d[gz * dist.nx + gx] * dist.cell
	}
	const BANK = 0.75
	const clearOf = (f, x, z) => D(x, z) > f.wmax + 0.1
	const notDeeper = (x0, z0, x1, z1) => D(x1, z1) >= D(x0, z0) - 1e-6

	// ---- the wave grid
	const N = { nx: 384, nz: 230, x0: -9.6, z0: -5.75, w: 19.2, h: 11.5, cell: 19.2 / 384 }
	let V = new Float32Array(N.nx * N.nz), Vp = new Float32Array(N.nx * N.nz)
	const dry = new Uint8Array(N.nx * N.nz), damp = new Float32Array(N.nx * N.nz).fill(1)
	const mapDry = () => {
		for (let z = 0; z < N.nz; z++) for (let x = 0; x < N.nx; x++) dry[z * N.nx + x] = wet(N.x0 + x * N.cell, N.z0 + z * N.cell) < 0.5 ? 1 : 0
	}
	mapDry()
	const waveBytes = new Uint8Array(N.nx * N.nz * 4)
	const waveTex = keep(new THREE.DataTexture(waveBytes, N.nx, N.nz, THREE.RGBAFormat, THREE.UnsignedByteType))
	waveTex.magFilter = waveTex.minFilter = THREE.LinearFilter
	waveTex.needsUpdate = true
	function waveStep() {
		const { nx, nz } = N, k = cfg().advanced.damping
		for (let z = 1; z < nz - 1; z++) {
			let s = z * nx + 1
			for (let x = 1; x < nx - 1; x++, s++) {
				const g = ((V[s - 1] + V[s + 1] + V[s - nx] + V[s + nx]) * 0.5 - Vp[s]) * k * damp[s]
				Vp[s] = dry[s] ? 0 : g
			}
		}
		const o = V
		V = Vp
		Vp = o
	}
	function poke(px, pz, r, amp) {
		const { nx, nz, x0, z0, cell } = N, cx = (px - x0) / cell, cz = (pz - z0) / cell, rr = r / cell, r2 = rr * rr
		const xa = Math.max(1, Math.floor(cx - rr)), xb = Math.min(nx - 2, Math.ceil(cx + rr))
		const za = Math.max(1, Math.floor(cz - rr)), zb = Math.min(nz - 2, Math.ceil(cz + rr))
		for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
			const d2 = (x - cx) ** 2 + (z - cz) ** 2
			if (d2 > r2) continue
			const s = z * nx + x
			if (!dry[s]) V[s] += amp * (0.5 + 0.5 * Math.cos(Math.PI * Math.sqrt(d2 / r2)))
		}
	}
	// a dip, a raised collar and a faint outer trough, so a splash leaves a train of
	// crests behind its first ring instead of one lone circle
	const splashAt = (x, z, r, amp) => (poke(x, z, r, amp), poke(x, z, r * 2.2, -amp * 0.28), poke(x, z, r * 3.6, amp * 0.1))
	function heightAt(x, z) {
		const { nx, nz, x0, z0, cell } = N
		const gx = clamp((x - x0) / cell, 1, nx - 2), gz = clamp((z - z0) / cell, 1, nz - 2)
		const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, s = iz * nx + ix
		return lerp(lerp(V[s], V[s + 1], fx), lerp(V[s + nx], V[s + nx + 1], fx), fz)
	}
	let waveMax = 0
	function packWaves() {
		const { nx, nz, cell } = N
		let m = 0
		for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
			const s = z * nx + x
			const l = x > 0 ? V[s - 1] : V[s], r = x < nx - 1 ? V[s + 1] : V[s], u = z > 0 ? V[s - nx] : V[s], d = z < nz - 1 ? V[s + nx] : V[s]
			const c = V[s], b = s * 4
			if (c > m) m = c
			else if (-c > m) m = -c
			waveBytes[b] = clamp(128 + (c / WAVE_H) * 127, 0, 255)
			waveBytes[b + 1] = clamp(128 + ((r - l) / (2 * cell) / WAVE_S) * 127, 0, 255)
			waveBytes[b + 2] = clamp(128 + ((d - u) / (2 * cell) / WAVE_S) * 127, 0, 255)
			waveBytes[b + 3] = clamp(128 + ((l + r + u + d - 4 * c) / WAVE_C) * 127, 0, 255)
		}
		waveMax = m
		waveTex.needsUpdate = true
	}
	const waveU = { uWave: { value: waveTex }, uWaveRect: { value: new THREE.Vector4(N.x0, N.z0, N.w, N.h) } }

	// ---- the baked floor
	const bakeRT = keep(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }))
	const rect = new THREE.Vector4(-i / 2, -e / 2, i, e)
	const rockU = []
	for (let r = 0; r < NR; r++) rockU.push(new THREE.Vector3(ROCKS[r * 3], ROCKS[r * 3 + 1], ROCKS[r * 3 + 2]))
	const bakeMat = keep(new THREE.ShaderMaterial({
		uniforms: {
			uRect: { value: rect }, uRocks: { value: rockU }, uShade: { value: color(DEFAULT_SHADOWS.color) }, uPx: { value: 1 }, uDock: { value: dockOn ? 1 : 0 },
		},
		vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
		fragmentShader: FS_BAKE, depthTest: false, depthWrite: false,
	}))
	const bakeScene = new THREE.Scene()
	const quadGeo = keep(new THREE.PlaneGeometry(2, 2))
	const bakeQuad = new THREE.Mesh(quadGeo, bakeMat)
	bakeQuad.frustumCulled = false
	bakeScene.add(bakeQuad)
	const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

	// a plane through a non-uniform grid: fine in the middle, one cell out to the far edge
	function wideGrid(w, h, sx, sz, far) {
		const xs = [-far], zs = [-far]
		for (let k = 0; k <= sx; k++) xs.push(-w / 2 + (w * k) / sx)
		for (let k = 0; k <= sz; k++) zs.push(-h / 2 + (h * k) / sz)
		xs.push(far)
		zs.push(far)
		const pos = new Float32Array(xs.length * zs.length * 3), idx = []
		for (let z = 0; z < zs.length; z++) for (let x = 0; x < xs.length; x++) pos.set([xs[x], 0, zs[z]], (z * xs.length + x) * 3)
		for (let z = 0; z < zs.length - 1; z++) for (let x = 0; x < xs.length - 1; x++) {
			const a = z * xs.length + x, b = a + 1, c = a + xs.length, d = c + 1
			idx.push(a, c, b, b, c, d)
		}
		const g = new THREE.BufferGeometry()
		g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
		g.setIndex(idx)
		return keep(g)
	}

	// ---- floor plate (under pass)
	const shadowRT = keep(new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }))
	const plateMat = keep(new THREE.ShaderMaterial({
		uniforms: {
			tPlate: { value: bakeRT.texture }, uK: { value: t / (t - n) }, uRect: { value: rect }, tShadow: { value: shadowRT.texture },
			uShadowVP: { value: new THREE.Matrix4() }, uShade: { value: new THREE.Color() }, uSoft: { value: 2.4 }, uShadowK: { value: 1 },
			uRockT: { value: new THREE.Color() }, uDockT: { value: new THREE.Color() }, uDock: { value: dockOn ? 1 : 0 },
		},
		vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
		fragmentShader: FS_PLATE,
	}))
	plateMat.toneMapped = false
	const plate = new THREE.Mesh(wideGrid(40, 26, 1, 1, 400), plateMat)
	plate.position.y = n
	plate.layers.set(L_UNDER)
	plate.frustumCulled = false
	scene.add(plate)

	// ---- water surface (top pass)
	const underRT = keep(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }))
	const rings = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0))
	const waterMat = keep(new THREE.ShaderMaterial({
		uniforms: {
			...waveU, tUnder: { value: underRT.texture }, tPlate: { value: bakeRT.texture }, uRect: { value: rect }, uRes: { value: new THREE.Vector2(1, 1) },
			uTime: { value: 0 }, uRingSpeed: { value: 0.34 }, uGlintPow: { value: 700 }, uSunDir: { value: SUN }, uCamAxes: { value: new THREE.Vector4(1, 0, 0, -1) },
			uRings: { value: rings }, uBob: { value: new THREE.Vector4(0, 0, 0, 0) }, uRipples: { value: 1 }, uGlints: { value: 1 }, uCrests: { value: 1 }, uShimmer: { value: 1 },
			uWaterT: { value: new THREE.Color() }, uCrestC: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, ...grade,
		},
		vertexShader: VS_WATER, fragmentShader: FS_WATER,
	}))
	waterMat.toneMapped = false
	const water = new THREE.Mesh(wideGrid(26, 17, 416, 272, 400), waterMat)
	water.layers.set(L_TOP)
	water.renderOrder = 1
	water.frustumCulled = false
	scene.add(water)

	// ---- sun camera for the shadow map
	const sunCam = new THREE.OrthographicCamera(-11.5, 11.5, 8.5, -8.5, 1, 50)
	sunCam.position.copy(SUN).multiplyScalar(22)
	sunCam.up.set(0, 0, -1)
	sunCam.lookAt(0, 0, 0)
	sunCam.updateMatrixWorld(true)
	sunCam.layers.set(L_CAST)
	plateMat.uniforms.uShadowVP.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse)

	// ---- pads, lotus flowers and leaves
	const kFloor = t / (t - n)
	const tints = { pad: { value: new THREE.Color() }, lotus: { value: new THREE.Color() }, leaf: { value: new THREE.Color() } }
	const floats = []
	for (let f = 0; f < FLOATS.length; f += 7) {
		const [k, id, on, stack, cx, cy, r] = FLOATS.slice(f, f + 7)
		const half = r * 1.12 * HT
		const geo = keep(new THREE.PlaneGeometry(half * 2, half * 2, 16, 16).rotateX(-Math.PI / 2))
		const sd = ((id * 0.618034 + 0.137) % 1)
		const mat = keep(new THREE.ShaderMaterial({
			uniforms: { ...waveU, uLift: { value: k === 1 ? 0.03 : k === 2 ? 0.008 : 0.006 + 0.004 * stack }, uKind: { value: k }, uSeed: { value: sd },
				uTint: k === 0 ? tints.pad : k === 1 ? tints.lotus : tints.leaf, ...grade },
			vertexShader: VS_FLOAT, fragmentShader: FS_FLOAT, transparent: true, depthWrite: false,
		}))
		mat.toneMapped = false
		const mesh = new THREE.Mesh(geo, mat)
		mesh.layers.set(L_TOP)
		mesh.renderOrder = k === 1 ? 20 : k === 2 ? 12 : 4 + stack
		const castMat = keep(new THREE.ShaderMaterial({ uniforms: { uKind: { value: k }, uSeed: { value: sd } }, vertexShader: VS_UV, fragmentShader: FS_FLOAT_CAST }))
		const cast = new THREE.Mesh(geo, castMat)
		cast.layers.set(L_CAST)
		cast.scale.setScalar(1.2)
		scene.add(cast)
		const x = (cx - PW / 2) * HT, z = (cy - PH / 2) * HT
		mesh.position.set(x, 0, z)
		scene.add(mesh)
		floats.push({ k, i: id, on, mesh, cast, x, z, hx: x, hz: z, vx: 0, vz: 0, a: 0, va: 0, r: r * HT * (k === 2 ? 0.7 : 0.88), show: true, parent: null, dx: 0, dz: 0 })
	}
	for (const f of floats) if (f.on >= 0) {
		f.parent = floats.find((p) => p.i === f.on) || null
		if (f.parent) (f.dx = f.x - f.parent.x), (f.dz = f.z - f.parent.z)
	}
	const pairGap = new Map()
	const RING10 = Array.from({ length: 10 }, (_, k) => [Math.cos((k / 10) * Math.PI * 2), Math.sin((k / 10) * Math.PI * 2)])
	const slopeAt = (x, z) => {
		const o = N.cell * 1.5
		return [(heightAt(x + o, z) - heightAt(x - o, z)) / (2 * o), (heightAt(x, z + o) - heightAt(x, z - o)) / (2 * o)]
	}
	const hand = { x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, on: false }
	function stepFloats(dt, T) {
		const drift = cfg().floats.drift
		const hs = Math.hypot(hand.vx, hand.vz)
		for (const S of floats) {
			if (S.parent || !S.show) continue
			if (hand.on && drift > 0) {
				const fx = S.x - hand.x, fz = S.z - hand.z, d = Math.hypot(fx, fz) + 1e-4, reach = S.r + 0.42
				if (d < reach) {
					const push = (1 - d / reach) ** 2 * (2.2 + hs * 2.4)
					S.vx += ((fx / d) * push + hand.vx * 0.9 * (1 - d / reach)) * drift * dt
					S.vz += ((fz / d) * push + hand.vz * 0.9 * (1 - d / reach)) * drift * dt
					S.va += ((fx * hand.vz - fz * hand.vx) / (d * d + 0.05)) * 0.35 * drift * dt
				}
			}
			const [sx, sz] = slopeAt(S.x, S.z)
			S.vx -= sx * 3.2 * dt
			S.vz -= sz * 3.2 * dt
			if (S.k === 0) {
				S.vx += (S.hx - S.x) * 0.55 * dt
				S.vz += (S.hz - S.z) * 0.55 * dt
				S.va += -S.a * 0.25 * dt
			} else {
				S.vx += (-S.z * 4e-3 + Math.sin(T * 0.1 + S.i) * 3e-3) * dt
				S.vz += S.x * 4e-3 * dt
			}
			const dv = Math.exp(-1.6 * dt), da = Math.exp(-1.9 * dt)
			S.vx *= dv
			S.vz *= dv
			S.va *= da
			const ox = S.x, oz = S.z
			S.x += S.vx * dt
			S.z += S.vz * dt
			S.a += S.va * dt
			let bx = 0, bz = 0
			for (const [cx, cz] of RING10) if (wet(S.x + cx * S.r * 0.8, S.z + cz * S.r * 0.8) < 0.5) (bx -= cx), (bz -= cz)
			if (bx || bz) {
				const bl = Math.hypot(bx, bz)
				S.x += (bx / bl) * 0.012
				S.z += (bz / bl) * 0.012
				const into = (S.vx * bx + S.vz * bz) / bl
				if (into < 0) (S.vx -= (bx / bl) * into * 1.3), (S.vz -= (bz / bl) * into * 1.3)
			}
			const sp = Math.hypot(S.x - ox, S.z - oz) / Math.max(dt, 1e-3)
			if (sp > 0.05) poke(S.x - (S.vx / (sp + 1e-3)) * S.r, S.z - (S.vz / (sp + 1e-3)) * S.r, S.r * 0.5, -35e-4 * Math.min(sp, 2))
		}
		const live = floats.filter((S) => !S.parent && S.show)
		for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
			const G = live[a], H = live[b], kx = H.x - G.x, kz = H.z - G.z, d = Math.hypot(kx, kz) + 1e-4, key = G.i * 64 + H.i
			let gap = pairGap.get(key)
			if (gap === undefined) {
				gap = Math.min((G.r + H.r) * (G.k === 0 && H.k === 0 ? 0.92 : 0.7), d * 0.995)
				pairGap.set(key, gap)
			}
			if (d < gap) {
				const push = (gap - d) * 0.5, ux = kx / d, uz = kz / d
				G.x -= ux * push
				G.z -= uz * push
				H.x += ux * push
				H.z += uz * push
				const rel = (H.vx - G.vx) * ux + (H.vz - G.vz) * uz
				if (rel < 0) (G.vx += ux * rel * 0.5), (G.vz += uz * rel * 0.5), (H.vx -= ux * rel * 0.5), (H.vz -= uz * rel * 0.5)
			}
		}
		damp.fill(1)
		for (const S of floats) {
			if (S.k !== 0 || !S.show) continue
			const rr = (S.r * 0.85) / N.cell, cx = (S.x - N.x0) / N.cell, cz = (S.z - N.z0) / N.cell
			for (let z = Math.max(1, Math.floor(cz - rr)); z <= Math.min(N.nz - 2, Math.ceil(cz + rr)); z++)
				for (let x = Math.max(1, Math.floor(cx - rr)); x <= Math.min(N.nx - 2, Math.ceil(cx + rr)); x++)
					if ((x - cx) ** 2 + (z - cz) ** 2 < rr * rr) damp[z * N.nx + x] = 0.94
		}
		for (const S of floats) {
			if (S.parent) {
				const P = S.parent, c = Math.cos(P.a), s = Math.sin(P.a)
				S.x = P.x + S.dx * c + S.dz * s
				S.z = P.z - S.dx * s + S.dz * c
				S.a = P.a + Math.sin(T * 0.7 + S.i) * 0.025
			}
			S.mesh.position.set(S.x, 0, S.z)
			S.mesh.rotation.y = -S.a
			S.cast.position.set(S.x, 0, S.z)
			S.cast.rotation.y = -S.a
		}
	}

	// ---- koi
	const FISH_Y = () => -cfg().advanced.fishDepth
	const Q = (t + 0.31) / t
	const COLS = 11
	const fishMatCast = keep(new THREE.ShaderMaterial({
		side: THREE.DoubleSide, uniforms: { uKind: { value: 0 }, uSeed: { value: 0 }, uLen: { value: 300 }, uPecW: { value: 28 }, uFlap: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, ...koiMarks(3) },
		vertexShader: VS_FISH, fragmentShader: FS_FISH, defines: { CASTER: "" },
	}))
	const fishTint = new THREE.Color()
	const all = FISH_SPINES.map((flat, fi) => {
		const NJ = flat.length / 2, g = keep(new THREE.BufferGeometry())
		const pos = new Float32Array(NJ * COLS * 3), uv = new Float32Array(NJ * COLS * 2), aw = new Float32Array(NJ * COLS), side = new Float32Array(NJ * COLS * 2), idx = []
		for (let r = 0; r < NJ; r++) for (let c = 0; c < COLS; c++) {
			const v = r * COLS + c
			uv[v * 2] = r / (NJ - 1)
			uv[v * 2 + 1] = (c / (COLS - 1)) * 2 - 1
			aw[v] = FISH_WIDTHS[fi][r] / FISH_HW
			if (r < NJ - 1 && c < COLS - 1) idx.push(v, v + COLS, v + 1, v + 1, v + COLS, v + COLS + 1)
		}
		g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
		g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
		g.setAttribute("aW", new THREE.BufferAttribute(aw, 1))
		g.setAttribute("aSide", new THREE.BufferAttribute(side, 2))
		g.setIndex(idx)
		const widthsPx = FISH_WIDTHS[fi]
		const mat = keep(new THREE.ShaderMaterial({
			uniforms: { uKind: { value: fi }, uSeed: { value: (fi * 0.37) % 1 }, uLen: { value: FISH_LEN[fi] }, uPecW: { value: widthsPx[9] }, uFlap: { value: 0 }, uTint: { value: fishTint }, ...koiMarks(fi) },
			vertexShader: VS_FISH, fragmentShader: FS_FISH, transparent: true, depthWrite: false, side: THREE.DoubleSide,
		}))
		const mesh = new THREE.Mesh(g, mat)
		mesh.frustumCulled = false
		mesh.layers.set(L_UNDER)
		mesh.renderOrder = 3 + fi
		scene.add(mesh)
		const castM = fishMatCast.clone()
		keep(castM)
		castM.uniforms.uLen.value = FISH_LEN[fi]
		castM.uniforms.uPecW.value = widthsPx[9]
		const cast = new THREE.Mesh(g, castM)
		cast.frustumCulled = false
		cast.layers.set(L_CAST)
		scene.add(cast)
		const rope = []
		for (let r = 0; r < NJ; r++) rope.push([(flat[r * 2] - PW / 2) * HT * Q, (flat[r * 2 + 1] - PH / 2) * HT * Q])
		const seg = rope.map((p, k) => (k ? Math.hypot(p[0] - rope[k - 1][0], p[1] - rope[k - 1][1]) : 0))
		const head0 = Math.atan2(rope[0][1] - rope[1][1], rope[0][0] - rope[1][0])
		const bend = rope.map((p, k) => {
			if (k < 2) return 0.09
			const a0 = Math.atan2(rope[k - 1][1] - rope[k - 2][1], rope[k - 1][0] - rope[k - 2][0]), a1 = Math.atan2(p[1] - rope[k - 1][1], p[0] - rope[k - 1][0])
			return Math.max(0.17, Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))) * 1.05)
		})
		const width = widthsPx.map((w) => w * HT * Q)
		const f = {
			fi, N: NJ, mesh, cast, g, sideArr: side, mat, rope0: rope.map((p) => [p[0], p[1]]), head0, rope, seg, bend,
			len: seg.reduce((a, b) => a + b, 0), lastHead: [rope[0][0], rope[0][1]], heading: head0, speed: 0.18, target: 0.3,
			cruise: 0.3 + ((fi * 0.37) % 1) * 0.17, wander: fi * 1.7, phase: fi * 2.1, beat: fi * 1.3, amp: 0, flee: 0,
			hw: FISH_HW * HT * Q, width, wmax: Math.max(...width), kiss: 6 + fi * 1.3, ring: 0.6, dir: 1, lure: null, scared: null,
			need: rope.map(() => [0, 0]), needW: rope.map(() => 0), flex: rope.map(() => [0, 0]), side: 0, sideT: 0, lastHeading: null, turnS: 0,
			tight: 9, tightS: null, yieldTo: null, ignore: null, lane: 0, laneS: 0, laneT: 0, turnMax: 0, turnV: 0, landS: 9,
			bankHit: false, escT: 0, escA: 0, pinT: 0, progT: 0, progAt: null, bankSide: 0, bankSideT: 0, pushed: false, wantRaw: 0,
			spine: rope.map((p) => [p[0], p[1]]),
		}
		return f
	})
	let fishes = all.slice(0, 5)
	const lane = { cx: 1.75, cz: -0.2, ax: 6.25, az: 3.8, lanes: [0.55, 0.82], lo: 0.52, hi: 0.85 }
	function assignLanes() {
		const ranked = fishes.map((o) => {
			const [x, z] = o.rope0[Math.floor(o.N / 2)], ox = (x - lane.cx) / lane.ax, oz = (z - lane.cz) / lane.az, a = Math.atan2(oz, ox)
			return { f: o, er: Math.hypot(ox, oz), tang: -Math.sin(a) * Math.cos(o.head0) + Math.cos(a) * Math.sin(o.head0) }
		}).sort((a, b) => a.er - b.er)
		const dir = Math.sign(ranked.reduce((s, r) => s + r.tang, 0)) || 1
		ranked.forEach((r, k) => {
			r.f.ring = lane.lanes[0] + ((lane.lanes[1] - lane.lanes[0]) * k) / Math.max(1, ranked.length - 1)
			r.f.dir = dir
		})
	}
	assignLanes()
	function freeRun(x, z, a) {
		for (let s = 0.25; s <= 2; s += 0.25) if (D(x + Math.cos(a) * s, z + Math.sin(a) * s) < BANK * 0.6) return s - 0.25
		return 2
	}
	function awayFromOthers(f) {
		let ax = 0, az = 0
		for (const S of fishes) {
			if (S === f || farApart(f, S, 0.3)) continue
			for (let a = 0; a < f.N; a += 2) for (let b = 0; b < S.N; b += 2) {
				const dx = f.rope[a][0] - S.spine[b][0], dz = f.rope[a][1] - S.spine[b][1], d = Math.hypot(dx, dz), m = f.width[a] + S.width[b] + 0.06
				if (d < m && d > 1e-5) {
					const w = (m - d) * (a < f.N / 3 ? 2 : 1)
					ax += (dx / d) * w
					az += (dz / d) * w
				}
			}
		}
		const l = Math.hypot(ax, az)
		return l > 1e-6 ? [ax / l, az / l] : [0, 0]
	}
	function escapeHeading(f) {
		const [ax, az] = awayFromOthers(f), [x, z] = f.rope[0]
		let best = f.heading, bestS = -1e9
		for (let k = 0; k < 16; k++) {
			const a = f.heading + (k / 16) * Math.PI * 2, run = freeRun(x, z, a), cx = lane.cx - x, cz = lane.cz - z, cl = Math.hypot(cx, cz) || 1
			let s = run * 2 + (ax * Math.cos(a) + az * Math.sin(a)) * 1.5 + ((cx / cl) * Math.cos(a) + (cz / cl) * Math.sin(a)) * 1 - Math.abs(turnTo(f.heading, a)) * 0.3
			if (run < 0.3) s -= 5
			if (s > bestS) (bestS = s), (best = a)
		}
		return best
	}
	const LOOK = [0.25, 0.6, 1, 1.5, 2.1, 2.8], GAP = 0.22
	const reachX = new Float64Array(16), reachZ = new Float64Array(16), reachR = new Float64Array(16), worstD = new Float64Array(16), worstT = new Float64Array(16)
	const farApart = (a, b, m) => {
		const p = a.rope[a.N >> 1], q = b.rope[b.N >> 1]
		return Math.hypot(p[0] - q[0], p[1] - q[1]) > (a.len + b.len) * 0.5 + m
	}
	function clearance(f, a, v, o) {
		let best = 1e9, when = 9
		if (farApart(f, o, v * 2.8 + o.speed * 2.8 + 0.8)) return [9, 9]
		const ox = Math.cos(o.heading) * o.speed, oz = Math.sin(o.heading) * o.speed, [x, z] = f.rope[0]
		for (const s of LOOK) {
			const px = x + Math.cos(a) * v * s, pz = z + Math.sin(a) * v * s
			for (let k = 0; k < o.N; k += 3) {
				const d = Math.hypot(px - (o.spine[k][0] + ox * s), pz - (o.spine[k][1] + oz * s)) - o.width[k] - f.wmax - GAP
				if (d < best) (best = d), (when = s)
			}
		}
		return [best, when]
	}
	function scare(x, z) {
		const reach = 2.6 * cfg().koi.shy
		for (const f of fishes) {
			const d = Math.hypot(f.rope[0][0] - x, f.rope[0][1] - z)
			if (d < reach) (f.flee = 0.8 + (reach - d) * 0.3), (f.scared = [x, z])
		}
	}
	function follow(f, held) {
		const r = f.rope
		let a = Math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0])
		if (held) a = f.heading + Math.PI
		for (let k = 1; k < f.N; k++) {
			let b = Math.atan2(r[k][1] - r[k - 1][1], r[k][0] - r[k - 1][0])
			const d = turnTo(a, b), m = f.bend[k]
			if (Math.abs(d) > m) b = a + Math.sign(d) * m
			r[k][0] = r[k - 1][0] + Math.cos(b) * f.seg[k]
			r[k][1] = r[k - 1][1] + Math.sin(b) * f.seg[k]
			a = b
		}
	}
	function stepFish(dt, T) {
		const C = cfg(), fs = C.koi.speed * (C.reduced ? 0.5 : 1), shy = C.koi.shy
		for (const o of fishes) (o.yieldTo = null), (o.ignore = null)
		for (let a = 0; a < fishes.length; a++) for (let b = a + 1; b < fishes.length; b++) {
			const S = fishes[a], O = fishes[b]
			if (farApart(S, O, 2.5)) continue
			const [cs] = clearance(S, S.heading, Math.max(S.speed, 0.15), O), [co] = clearance(O, O.heading, Math.max(O.speed, 0.15), S)
			if (cs >= 0 && co >= 0) continue
			let y
			if (cs < 0 && co < 0) y = S.flee > 0 && !(O.flee > 0) ? O : (O.flee > 0 && !(S.flee > 0)) || S.speed <= O.speed ? S : O
			else y = cs < 0 ? S : O
			const w = y === S ? O : S
			y.yieldTo = w
			;(w.ignore || (w.ignore = new Set())).add(y)
		}
		for (const o of fishes) {
			const [x, z] = o.rope[0]
			o.wander += (Math.sin(T * 0.23 + o.phase) * 0.6 + Math.sin(T * 0.09 + o.phase * 3.1) * 0.4) * dt * 0.6
			const ox = (x - lane.cx) / lane.ax, oz = (z - lane.cz) / lane.az, er = Math.hypot(ox, oz), th = Math.atan2(oz, ox)
			const tx = -Math.sin(th) * lane.ax * o.dir, tz = Math.cos(th) * lane.az * o.dir, nx = Math.cos(th) / lane.ax, nz = Math.sin(th) / lane.az
			const nl = Math.hypot(nx, nz), tl = Math.hypot(tx, tz)
			const pull = clamp((clamp(o.ring + o.laneS + Math.sin(o.wander) * 0.05, lane.lo, lane.hi) - er) * 3.5, -0.9, 0.9)
			let want = Math.atan2(tz / tl + (nz / nl) * pull, tx / tl + (nx / nl) * pull)
			const need = Math.min(2, o.len * 0.55 + 0.3 + o.speed * 0.5), ahead = freeRun(x, z, o.heading)
			if (ahead < need) {
				const l = freeRun(x, z, o.heading - 0.8), r = freeRun(x, z, o.heading + 0.8)
				want = o.heading + (l > r ? -1 : 1) * Math.min(1.4, (need - ahead) * 1.6)
			}
			let lureD = 1e9
			if (o.lure && !(o.flee > 0)) {
				lureD = Math.hypot(o.lure[0] - x, o.lure[1] - z)
				want = o.heading + clamp(turnTo(o.heading, Math.atan2(o.lure[1] - z, o.lure[0] - x)), -1.2, 1.2)
			}
			if (hand.on) {
				let near = 1e9
				for (let k = 0; k < o.N; k += 4) near = Math.min(near, Math.hypot(o.spine[k][0] - hand.x, o.spine[k][1] - hand.z))
				const hv = Math.hypot(hand.vx, hand.vz)
				if (shy > 0 && near < (0.9 + Math.min(hv, 3) * 0.25) * shy) o.flee = Math.max(o.flee, 0.7)
			}
			if (o.flee > 0) {
				want = Math.atan2(z - hand.z, x - hand.x)
				if (o.scared) want = Math.atan2(z - o.scared[1], x - o.scared[0])
				if (er > 0.95) want += turnTo(want, Math.atan2(lane.cz - z, lane.cx - x)) * Math.min(0.8, (er - 0.95) * 3)
				if (freeRun(x, z, want) < 0.8) want += (freeRun(x, z, want - 1) > freeRun(x, z, want + 1) ? -1 : 1) * 1.1
				o.flee -= dt
				if (o.flee <= 0) o.scared = null
			}
			const cruise = o.cruise * fs, v = Math.max(o.speed, 0.7 * cruise, 0.06), touching = []
			let tight = 9
			for (const Y of fishes) {
				if (Y === o || farApart(o, Y, 0.9)) continue
				let best = 1e9, bx = 0, bz = 0
				for (let a = 0; a < o.N; a += 3) for (let b = 0; b < Y.N; b += 3) {
					const dx = Y.spine[b][0] - o.rope[a][0], dz = Y.spine[b][1] - o.rope[a][1], d = Math.hypot(dx, dz), g = d - o.width[a] - Y.width[b] - 0.1
					if (g < best) (best = g), (bx = dx / (d || 1)), (bz = dz / (d || 1))
				}
				if (best < 0.6) touching.push([bx, bz, 0.6 - best, 1, best]), (tight = Math.min(tight, best))
			}
			o.tight = tight
			o.tightS = (o.tightS ?? tight) + (tight - (o.tightS ?? tight)) * Math.min(1, dt * 3)
			const raw = want, boxed = o.bankHit || o.landS < 2.5, bolt = o.flee > 0 && !!o.scared
			const turnLen = o.len * (boxed || lureD < 1e9 ? 0.3 : bolt ? 0.4 : 0.42), rate = v / turnLen, span = boxed ? 15 : 7
			const horizon = lureD < 1e9 ? Math.max(0.3, (lureD - 0.2) / v) : 99
			const near = fishes.filter((Y) => Y !== o && !farApart(o, Y, v * 6 + Y.speed * 6 + 0.8))
			// each near koi's middle joint and the farthest its body reaches from it: a probe
			// that clears that circle cannot overlap the koi, and only overlaps cost anything
			for (let yi = 0; yi < near.length; yi++) {
				const Y = near[yi], m = Y.spine[Y.N >> 1]
				let r = 0
				for (let q = 0; q < Y.N; q += 3) r = Math.max(r, Math.hypot(Y.spine[q][0] - m[0], Y.spine[q][1] - m[1]) + Y.width[q])
				reachX[yi] = m[0]
				reachZ[yi] = m[1]
				reachR[yi] = r + o.wmax + GAP
			}
			let pick = want, pickCost = 1e9, soon = 9, landAt = 9
			for (let s = -span; s <= span; s++) {
				const cand = want + s * 0.2
				let cost = Math.abs(s * 0.2) * (lureD < 1e9 ? 2.4 : 0.6) + Math.abs(turnTo(o.heading, cand)) * 0.25, hit = 9
				let px = x, pz = z, ph = o.heading, land = 9, bank = 0
				for (let yi = 0; yi < near.length; yi++) (worstD[yi] = 1e9), (worstT[yi] = 9)
				for (let k = 1; k <= 20; k++) {
					const tk = k * 0.3
					ph += clamp(turnTo(ph, cand), -rate * 0.3, rate * 0.3)
					px += Math.cos(ph) * v * 0.3
					pz += Math.sin(ph) * v * 0.3
					if (tk < horizon) {
						const dd = D(px, pz)
						if (land === 9 && dd < o.wmax + 0.1) land = tk
						if (dd < BANK) bank += ((BANK - dd) / BANK) * (1.2 / (tk + 0.6))
						const re = Math.hypot((px - lane.cx) / lane.ax, (pz - lane.cz) / lane.az)
						if (re > 0.97) bank += (re - 0.97) * 1.5
					}
					for (let yi = 0; yi < near.length; yi++) {
						const Y = near[yi], yx = Math.cos(Y.heading) * Y.speed * tk, yz = Math.sin(Y.heading) * Y.speed * tk
						if (Math.hypot(px - reachX[yi] - yx, pz - reachZ[yi] - yz) >= reachR[yi]) continue
						let d = 1e9
						for (let q = 0; q < Y.N; q += 3) d = Math.min(d, Math.hypot(px - Y.spine[q][0] - yx, pz - Y.spine[q][1] - yz) - Y.width[q])
						d -= o.wmax + GAP
						if (d < worstD[yi]) (worstD[yi] = d), (worstT[yi] = tk)
					}
				}
				near.forEach((Y, yi) => {
					const d = worstD[yi], tk = worstT[yi]
					if (d >= 0) return
					const w = o.ignore && o.ignore.has(Y) ? 0.25 : 1
					cost += (4 + -d * (9 / (tk + 0.25))) * w
					hit = Math.min(hit, tk)
				})
				if (land < 9) cost += 4 + 9 / (land + 0.5)
				cost += bank * 1.2
				let lean = 0
				for (const [tx2, tz2, depth, w] of touching) lean += (Math.cos(cand) * tx2 + Math.sin(cand) * tz2) * depth * 9 * w
				cost += clamp(lean, -2, 2)
				if (o.side && o.sideT > 0 && s && Math.sign(s) !== o.side) cost += 0.6
				if (cost < pickCost) (pickCost = cost), (pick = cand), (soon = hit), (landAt = land)
			}
			o.landS = landAt
			const steps = Math.round(turnTo(want, pick) / 0.2)
			if ((soon < 9 || tight < 0.3) && steps) (o.side = Math.sign(steps)), (o.sideT = 2.5)
			else o.sideT = (o.sideT || 0) - dt
			want = pick
			const turn = turnTo(o.heading, o.escT > 0 ? o.escA : want)
			const steer = !(o.escT > 0) && o.bankSideT > 0 && Math.sign(turn) !== o.bankSide ? o.bankSide * Math.max(0.6, Math.abs(turn)) : turn
			const radius = o.len * (o.escT > 0 || landAt < 3 || o.bankHit || lureD < 1e9 ? 0.3 : bolt ? 0.4 : o.flee > 0 || soon < 9 || tight < 0.3 || o.yieldTo ? 0.5 : Math.abs(steer) > 1.2 ? 0.6 : 0.75)
			o.turnMax = Math.max(o.speed, 0.06) / radius
			if (o.escT > 0) o.turnMax = Math.max(o.turnMax, 0.9)
			const tv = clamp(steer * 1.2, -o.turnMax, o.turnMax), acc = Math.max(0.25, o.turnMax * 2.5) * dt
			o.turnV = o.turnV + clamp(tv - o.turnV, -acc, acc)
			o.heading += o.turnV * dt
			const pulse = 0.88 + 0.12 * Math.sin(T * 0.21 + o.phase * 2.3)
			let slow = o.yieldTo || soon < 1.2 ? 0.8 : 1, lead = null
			for (const Y of fishes) {
				if (Y === o || Y.flee > 0) continue
				const dx = Y.rope[Y.N - 1][0] - x, dz = Y.rope[Y.N - 1][1] - z, d = Math.hypot(dx, dz)
				if (d < 2.2 && dx * Math.cos(o.heading) + dz * Math.sin(o.heading) > 0 && Math.cos(turnTo(o.heading, Y.heading)) > 0.5) {
					slow = Math.min(slow, Math.max(0.75, Y.speed / Math.max(cruise, 0.05)))
					if (!lead || d < lead.d) lead = { o: Y, d }
				}
			}
			if (lead && !(o.laneT > 0) && o.cruise > lead.o.cruise) {
				const mine = o.ring + o.laneS, theirs = lead.o.ring + lead.o.laneS
				if (Math.abs(mine - theirs) < 0.12) {
					o.lane = (theirs > mine ? -1 : 1) * 0.12
					if (mine + o.lane > lane.hi || mine + o.lane < lane.lo) o.lane = -o.lane
					o.laneT = 12
				}
			}
			o.laneT -= dt
			if (!(o.laneT > 0)) o.lane = 0
			o.laneS += (o.lane - o.laneS) * Math.min(1, dt * 0.5)
			o.target = bolt ? 1.15 * fs : o.flee > 0 ? Math.max(cruise * 2.4, 0.85 * fs) : cruise * pulse * slow
			if (lureD < 1e9) o.target = lureD < 0.5 ? 0.1 * fs : lureD < 0.9 ? 0.17 * fs : cruise * 0.85
			o.speed += (o.target - o.speed) * Math.min(1, dt * (o.flee > 0 ? 2.2 : 1.2))
			const P = o.rope, hx = P[0][0] + Math.cos(o.heading) * o.speed * dt, hz = P[0][1] + Math.sin(o.heading) * o.speed * dt
			o.bankHit = false
			o.pushed = false
			o.bankSideT -= dt
			o.wantRaw = raw
			o.escT -= dt
			if (clearOf(o, hx, hz) || notDeeper(P[0][0], P[0][1], hx, hz)) (P[0][0] = hx), (P[0][1] = hz)
			else {
				o.bankHit = true
				if (!(o.bankSideT > 0)) o.bankSide = Math.sign(turnTo(o.heading, o.escT > 0 ? o.escA : o.wantRaw)) || (freeRun(P[0][0], P[0][1], o.heading - 1.2) > freeRun(P[0][0], P[0][1], o.heading + 1.2) ? -1 : 1)
				o.bankSideT = 1.5
				const sd = o.bankSide
				o.turnV = sd * Math.max(Math.abs(o.turnV), (Math.max(o.speed, 0.15) / (o.len * 0.3)) * 1.3)
				let moved = false
				for (const w of [0.9, 1.5, 2.2]) {
					const ax = P[0][0] + Math.cos(o.heading + sd * w) * o.speed * dt, az = P[0][1] + Math.sin(o.heading + sd * w) * o.speed * dt
					if (clearOf(o, ax, az) || notDeeper(P[0][0], P[0][1], ax, az)) {
						P[0][0] = ax
						P[0][1] = az
						moved = true
						break
					}
				}
				o.pinT = moved ? 0 : o.pinT + dt
				if (o.pinT > 0.25 && !(o.escT > 0)) (o.escA = escapeHeading(o)), (o.escT = 1.5)
			}
			{
				const x0 = P[0][0], z0 = P[0][1]
				let wx = x0, wz = z0, px = 0, pz = 0
				for (const X of fishes) {
					if (X === o || farApart(o, X, 0.5)) continue
					for (let k = 0; k < X.N; k += 2) {
						const dx = x0 - X.spine[k][0], dz = z0 - X.spine[k][1], d = Math.hypot(dx, dz), m = X.width[k] + o.wmax + 0.2
						if (d < m && d > 1e-5) (px += (dx / d) * (m - d)), (pz += (dz / d) * (m - d))
					}
				}
				if (px || pz) {
					const tm = o.turnMax || 0.3, s = Math.max(0.3, tm * 2) * dt
					o.heading += clamp(turnTo(o.heading, Math.atan2(pz, px)), -s, s)
					o.turnV = clamp(o.turnV, -tm * 2, tm * 2)
				}
				for (let it = 0; it < 2; it++) for (const X of fishes) {
					if (X === o || farApart(o, X, 0.5)) continue
					for (let k = 0; k < X.N; k += 2) {
						const dx = wx - X.spine[k][0], dz = wz - X.spine[k][1], d = Math.hypot(dx, dz), m = X.width[k] + o.wmax + 0.05
						if (d < m && d > 1e-5) {
							const s = Math.min(m - d, 0.7 * dt + Math.max(0, o.speed) * dt)
							wx += (dx / d) * s
							wz += (dz / d) * s
						}
					}
				}
				if ((wx !== x0 || wz !== z0) && (clearOf(o, wx, wz) || notDeeper(x0, z0, wx, wz))) {
					const mx = wx - o.lastHead[0], mz = wz - o.lastHead[1]
					P[0][0] = wx
					P[0][1] = wz
					o.pushed = true
					if (Math.hypot(mx, mz) > 1e-4) {
						const s = (o.turnMax || 0.3) * 1.5 * dt
						o.heading += clamp(turnTo(o.heading, Math.atan2(mz, mx)), -s, s)
					}
				}
				o.lastHead = [P[0][0], P[0][1]]
			}
			// A head shoved sideways (by another koi, or deflected off the bank) must not
			// lever the body round: with every joint at its bend limit the body is rigid,
			// and turning the first segment ~5 deg a frame swung the tail ~26 px a frame.
			// Past HEAD_TURN_MAX the first joint slides with the head instead.
			{
				const r1 = P[1], a0 = Math.atan2(r1[1] - z, r1[0] - x), d = turnTo(a0, Math.atan2(r1[1] - P[0][1], r1[0] - P[0][0])), lim = HEAD_TURN_MAX * dt
				if (Math.abs(d) > lim) {
					const a = a0 + Math.sign(d) * lim
					r1[0] = P[0][0] + Math.cos(a) * o.seg[1]
					r1[1] = P[0][1] + Math.sin(a) * o.seg[1]
				}
			}
			follow(o, false)
			o.progT += dt
			if (o.progT > 1.5) {
				const [ax, az] = o.progAt || P[0]
				if (Math.hypot(P[0][0] - ax, P[0][1] - az) < 0.15 && !(o.escT > 0) && !(lureD < 1e9)) (o.escA = escapeHeading(o)), (o.escT = 2)
				o.progAt = [P[0][0], P[0][1]]
				o.progT = 0
			}
		}
		// swim wave along the body
		for (const o of fishes) {
			const r = o.rope, ha = Math.atan2(r[0][1] - r[1][1], r[0][0] - r[1][0])
			o.heading = ha + turnTo(ha, o.heading)
			o.amp = Math.min(1, o.amp + dt * 0.5)
			o.beat += dt * (2 + o.speed * 5)
			const sp = Math.abs(turnTo(o.lastHeading ?? o.heading, o.heading)) / Math.max(dt, 1e-3)
			o.lastHeading = o.heading
			o.turnS += (sp - o.turnS) * Math.min(1, dt * 4)
			const amp = ((o.amp * (0.03 + Math.min(o.speed, 0.8) * 0.05) * o.len) / (1 + o.turnS * 1.5)) * clamp(((o.tightS ?? 9) + 0.05) / 0.35, 0.3, 1)
			for (let k = 0; k < o.N; k++) {
				const s = k / (o.N - 1), a = r[Math.max(0, k - 1)], b = r[Math.min(o.N - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1
				const off = amp * (0.08 + 0.92 * s * s) * Math.sin(o.beat - s * 5.2)
				o.spine[k][0] = r[k][0] - (dz / l) * off
				o.spine[k][1] = r[k][1] + (dx / l) * off
			}
		}
		for (const o of fishes) {
			for (const q of o.need) (q[0] = 0), (q[1] = 0)
			o.needW.fill(0)
		}
		// bodies that touch flex aside. Contact is measured on the bodies as they swim,
		// not on last frame's flexed ones: measured on the flexed bodies, a push that
		// cleared the contact let it close again the next frame, and the touching joints
		// buzzed back and forth every frame (worst while two koi turned together).
		for (let a = 0; a < fishes.length; a++) for (let b = a + 1; b < fishes.length; b++) {
			const S = fishes[a], O = fishes[b]
			if (farApart(S, O, 0.7)) continue
			const share = S.yieldTo === O ? 0.75 : O.yieldTo === S ? 0.25 : 0.5
			for (let p = 0; p < S.N; p += 2) for (let q = 0; q < O.N; q += 2) {
				const ax = S.spine[p][0], az = S.spine[p][1], bx = O.spine[q][0], bz = O.spine[q][1]
				const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), m = S.width[p] + O.width[q] + 0.04
				if (d >= m + 0.06 || d < 1e-5) continue
				const over = m + 0.06 - d, ux = dx / d, uz = dz / d
				for (let w = -6; w <= 6; w++) {
					const g = Math.exp(-(w * w) / 10), ps = p + w, qs = q + w
					if (ps >= 0 && ps < S.N) (S.need[ps][0] -= ux * over * share * g), (S.need[ps][1] -= uz * over * share * g), (S.needW[ps] += g)
					if (qs >= 0 && qs < O.N) (O.need[qs][0] += ux * over * (1 - share) * g), (O.need[qs][1] += uz * over * (1 - share) * g), (O.needW[qs] += g)
				}
			}
		}
		const kiss = cfg().koi.kiss, fy = FISH_Y()
		for (const o of fishes) {
			const r = o.rope
			for (let k = 0; k < o.N; k++) {
				// many joint pairs push one joint: average them where they overlap, so it
				// moves by the overlap once rather than once per pair
				const q = o.need[k], nw = Math.max(1, o.needW[k]), qx = q[0] / nw, qz = q[1] / nw
				const l = Math.hypot(qx, qz), c = l > 0.26 ? 0.26 / l : 1, w = Math.min(1, dt * (l > 0.06 ? 16 : l > 0 ? 8 : 2.5))
				o.flex[k][0] += (qx * c - o.flex[k][0]) * w
				o.flex[k][1] += (qz * c - o.flex[k][1]) * w
				o.spine[k][0] += o.flex[k][0]
				o.spine[k][1] += o.flex[k][1]
			}
			const pos = o.g.attributes.position.array
			for (let k = 0; k < o.N; k++) {
				const a = o.spine[Math.max(0, k - 1)], b = o.spine[Math.min(o.N - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l
				for (let c = 0; c < COLS; c++) {
					const lat = ((c / (COLS - 1)) * 2 - 1) * o.hw, bw = o.width[k], bulge = Math.abs(lat) < bw ? 0.35 * bw * Math.sqrt(1 - (lat / bw) ** 2) : 0, v = k * COLS + c
					pos[v * 3] = o.spine[k][0] + sx * lat
					pos[v * 3 + 1] = fy + bulge
					pos[v * 3 + 2] = o.spine[k][1] + sz * lat
					o.sideArr[v * 2] = sx
					o.sideArr[v * 2 + 1] = sz
				}
			}
			o.g.attributes.position.needsUpdate = true
			o.g.attributes.aSide.needsUpdate = true
			o.mat.uniforms.uFlap.value = 0.18 * Math.sin(o.beat * 0.8)
			o.kiss -= dt
			if (o.kiss < 0) {
				if (kiss) poke(r[0][0], r[0][1], 0.07, -0.025)
				o.kiss = 7 + ((o.beat * 13.7) % 1) * 10
			}
			if (o.speed > 0.9) poke(r[o.N >> 1][0], r[o.N >> 1][1], 0.12, -4e-3 * o.speed)
		}
	}

	// ---- the angler
	const atH = (x, y, h) => {
		const s = (t - h) / t
		return new THREE.Vector3((x - PW / 2) * HT * s, h, (y - PH / 2) * HT * s)
	}
	const tintMan = { value: new THREE.Color() }, tintRod = { value: new THREE.Color() }, tintBob = { value: new THREE.Color() }
	function sprite(box, h, pivot, fs, extra) {
		const a = atH(box.x0, box.y0, h), b = atH(box.x1, box.y1, h)
		const c = pivot ? atH(pivot[0], pivot[1], h) : a.clone().add(b).multiplyScalar(0.5)
		const geo = keep(new THREE.PlaneGeometry(b.x - a.x, b.z - a.z).rotateX(-Math.PI / 2))
		geo.translate((a.x + b.x) / 2 - c.x, 0, (a.z + b.z) / 2 - c.z)
		const mat = keep(new THREE.ShaderMaterial({ uniforms: { ...extra, ...grade }, vertexShader: VS_UV, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }))
		mat.toneMapped = false
		const m = new THREE.Mesh(geo, mat)
		m.position.copy(c)
		m.layers.set(L_TOP)
		scene.add(m)
		return m
	}
	const man = sprite(MAN, 0.33, null, FS_MAN, { uTint: tintMan, uFade: { value: 1 } })
	man.renderOrder = 30
	const hat = sprite({ x0: HAT.c[0] - HAT.r * 1.03, y0: HAT.c[1] - HAT.r * 1.03, x1: HAT.c[0] + HAT.r * 1.03, y1: HAT.c[1] + HAT.r * 1.03 }, 0.64, HAT.c, FS_HAT, { uTint: tintMan, uAng: { value: 0 } })
	hat.renderOrder = 31
	const grip = atH(ROD.grip[0], ROD.grip[1], 0.62), tip = atH(ROD.tip[0], ROD.tip[1], 1.25), rodLen = grip.distanceTo(tip)
	const buttLen = (rodLen * Math.hypot(ROD.grip[0] - ROD.butt[0], ROD.grip[1] - ROD.butt[1])) / Math.hypot(ROD.tip[0] - ROD.grip[0], ROD.tip[1] - ROD.grip[1])
	const rest = { yaw: Math.atan2(tip.z - grip.z, tip.x - grip.x), pitch: Math.asin((tip.y - grip.y) / rodLen) }
	const RN = 48
	const rodGeo = keep(new THREE.BufferGeometry())
	{
		const pos = new Float32Array(RN * 2 * 3), uv = new Float32Array(RN * 2 * 2), idx = []
		for (let s = 0; s < RN; s++) for (let o = 0; o < 2; o++) {
			const g = s * 2 + o
			uv[g * 2] = s / (RN - 1)
			uv[g * 2 + 1] = o
			if (s < RN - 1 && o === 0) idx.push(g, g + 2, g + 1, g + 1, g + 2, g + 3)
		}
		rodGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3))
		rodGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
		rodGeo.setIndex(idx)
	}
	const rodMat = keep(new THREE.ShaderMaterial({ uniforms: { uTint: tintRod, ...grade }, vertexShader: VS_UV, fragmentShader: FS_ROD, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }))
	rodMat.toneMapped = false
	const rod = new THREE.Mesh(rodGeo, rodMat)
	rod.frustumCulled = false
	rod.layers.set(L_TOP)
	rod.renderOrder = 33
	scene.add(rod)
	const rodCastGeo = keep(rodGeo.clone())
	const rodCastMat = keep(new THREE.ShaderMaterial({ uniforms: {}, vertexShader: VS_UV, fragmentShader: "varying vec2 vUv; void main(){ if (abs(vUv.y * 2. - 1.) > mix(.95, .38, vUv.x)) discard; gl_FragColor = vec4(0.8); }", side: THREE.DoubleSide }))
	const rodCast = new THREE.Mesh(rodCastGeo, rodCastMat)
	rodCast.frustumCulled = false
	rodCast.layers.set(L_CAST)
	scene.add(rodCast)
	const hands = sprite(HANDS, 0.66, null, FS_HANDS, { uTint: tintMan })
	hands.renderOrder = 34
	const LN = 28
	const lineGeo = keep(new THREE.BufferGeometry())
	{
		lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(LN * 2 * 3), 3))
		lineGeo.setAttribute("aCover", new THREE.BufferAttribute(new Float32Array(LN * 2 * 2), 2))
		const idx = []
		for (let s = 0; s < LN - 1; s++) idx.push(s * 2, s * 2 + 2, s * 2 + 1, s * 2 + 1, s * 2 + 2, s * 2 + 3)
		lineGeo.setIndex(idx)
	}
	const lineMat = keep(new THREE.ShaderMaterial({
		uniforms: { uColor: { value: new THREE.Color() }, ...grade },
		vertexShader: "attribute vec2 aCover; varying vec2 vC; void main(){ vC = aCover; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
		fragmentShader: `${GLSL_GRADE}\nuniform vec3 uColor; varying vec2 vC;\nvoid main(){ float e = 1. - smoothstep(.5, 1., abs(vC.x)); gl_FragColor = vec4(mfGrade(uColor), 0.85 * vC.y * e);\n#include <colorspace_fragment>\n}`,
		transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
	}))
	lineMat.toneMapped = false
	const line = new THREE.Mesh(lineGeo, lineMat)
	line.frustumCulled = false
	line.layers.set(L_TOP)
	line.renderOrder = 32
	scene.add(line)
	const bobRest = atH(BOB.c[0], BOB.c[1], 0)
	const bob = sprite({ x0: BOB.c[0] - BOB.r, y0: BOB.c[1] - BOB.r, x1: BOB.c[0] + BOB.r, y1: BOB.c[1] + BOB.r }, 0, BOB.c, FS_BOB, { uTint: tintBob, uFade: { value: 1 }, uGraded: { value: 1 } })
	bob.renderOrder = 29
	const rig = [man, hat, rod, rodCast, hands, line, bob]
	
	const st = {
		state: "wait", t: 0, waitFor: 5, yaw: rest.yaw, pitch: rest.pitch, bend: 0, bendV: 0, pitchV: 0, bob: bobRest.clone(), bobV: 0,
		from: { pitch: 0, yaw: 0 }, to: bobRest.clone(), slack: 1, hat: 0, fish: null, ring: 0, castFrom: null, nib: 0,
		drive: 0,
	}
	function castSpot() {
		for (let k = 0; k < 40; k++) {
			const a = rest.yaw + (rand() - 0.5) * 0.8, d = 3.6 + rand() * 1.4, x = grip.x + Math.cos(a) * d, z = grip.z + Math.sin(a) * d
			if (wet(x, z) < 0.5 || freeRun(x, z, 0) < 0.4 || freeRun(x, z, Math.PI) < 0.4) continue
			if (floats.some((f) => f.show && Math.hypot(f.x - x, f.z - z) < f.r + 0.25)) continue
			return new THREE.Vector3(x, 0, z)
		}
		return bobRest.clone()
	}
	const clock = { t: 0 }
	let ringN = 0
	const ring = (x, z, amp, at) => rings[ringN++ % rings.length].set(x, z, at ?? clock.t, amp)
	function reel() {
		st.state = "back"
		st.t = 0
		st.from = { pitch: st.pitch, yaw: st.yaw }
		if (st.fish) (st.fish.lure = null), (st.fish = null)
	}
	const dirOf = (yaw, pitch) => new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))
	const rodPts = Array.from({ length: RN }, () => new THREE.Vector3()), rodY0 = new Float32Array(RN)
	const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3()
	function layRod() {
		const R = dirOf(st.yaw, st.pitch)
		const toBob = tmpA.copy(st.bob).sub(tmpB.copy(grip).addScaledVector(R, rodLen))
		const I = toBob.addScaledVector(R, -toBob.dot(R)).normalize()
		for (let k = 0; k < RN; k++) {
			const s = k / (RN - 1), along = -buttLen + s * (buttLen + rodLen), j = Math.max(0, along / rodLen)
			rodPts[k].copy(grip).addScaledVector(R, along).addScaledVector(I, st.bend * j * j * rodLen * 0.32)
			if (st.bend) rodPts[k].addScaledVector(R, -st.bend * j * j * j * rodLen * 0.06)
		}
		const P = rodGeo.attributes.position.array, C = rodCastGeo.attributes.position.array
		for (let k = 0; k < RN; k++) {
			const a = rodPts[Math.max(0, k - 1)], b = rodPts[Math.min(RN - 1, k + 1)]
			let dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz)
			if (l < 1e-4) (dx = Math.cos(st.yaw)), (dz = Math.sin(st.yaw)), (l = 1)
			const w = (ROD.half * HT * (t - rodPts[k].y)) / t, sx = (-dz / l) * w, sz = (dx / l) * w
			for (let o = 0; o < 2; o++) {
				const sg = o ? 1 : -1, q = (k * 2 + o) * 3
				P[q] = rodPts[k].x + sx * sg
				P[q + 1] = rodPts[k].y
				P[q + 2] = rodPts[k].z + sz * sg
				C[q] = P[q]
				C[q + 1] = -0.57 + 0.5 * (rodPts[k].y - rodY0[k])
				C[q + 2] = P[q + 2]
			}
		}
		rodGeo.attributes.position.needsUpdate = true
		rodCastGeo.attributes.position.needsUpdate = true
	}
	layRod()
	for (let k = 0; k < RN; k++) rodY0[k] = rodPts[k].y
	layRod()
	function layLine() {
		const R = rodPts[RN - 1], o = st.bob, P = lineGeo.attributes.position.array, A = lineGeo.attributes.aCover.array
		const dx = o.x - R.x, dz = o.z - R.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, sg = nz >= 0 ? 1 : -1
		for (let k = 0; k < LN; k++) {
			const s = k / (LN - 1), sag = 4 * s * (1 - s)
			const x = R.x + (o.x - R.x) * s + nx * sg * 0.03 * st.slack * sag
			const y = R.y + (o.y + 0.01 - R.y) * Math.pow(s, 1 - 0.6 * st.slack) - 0.05 * st.slack * sag
			const z = R.z + (o.z - R.z) * s + nz * sg * 0.03 * st.slack * sag
			const w = (0.55 * HT * (t - y)) / t, dw = Math.max(w, pxW * 0.75 * ((t - y) / t)) * 1.6
			for (let q = 0; q < 2; q++) {
				const b = (k * 2 + q) * 3, g = q ? 1 : -1
				P[b] = x + nx * dw * g
				P[b + 1] = y
				P[b + 2] = z + nz * dw * g
				A[(k * 2 + q) * 2] = g
				A[(k * 2 + q) * 2 + 1] = Math.min(1, (w * 1.6) / dw)
			}
		}
		lineGeo.attributes.position.needsUpdate = true
		lineGeo.attributes.aCover.needsUpdate = true
	}
	function stepAngler(dt, T) {
		const o = st, C = cfg()
		o.t += dt
		const spring = (x, v, to, k, d) => {
			v += ((to - x) * k - v * d) * dt
			return [x + v * dt, v]
		}
		let pitchTo = rest.pitch + 0.02 * Math.sin(T * 0.7), yawTo = rest.yaw + 0.015 * Math.sin(T * 0.4), bendTo = 0, slackTo = 1
		// the float heaves a little on its own; that heave (not the swell it rides)
		// is fed back into the wave grid, so it sends out real ripples round itself
		let heave = 0.004 * Math.sin(T * 7.2) + 0.0025 * Math.sin(T * 11.3 + 1) + 0.003 * Math.sin(T * 1.7)
		let bobY = heightAt(o.bob.x, o.bob.z) + heave
		const f = o.fish, head = f && f.rope[0]
		switch (o.state) {
			case "wait":
				o.ring -= dt
				if (o.ring < 0) (ring(o.bob.x, o.bob.z, 0.45), (o.ring = 2.2 + rand() * 1.5))
				if (C.angler.fishing && C.koi.show && o.t > o.waitFor) {
					let best = null, bd = 1e9
					for (const S of fishes) {
						const d = Math.hypot(S.rope[0][0] - o.bob.x, S.rope[0][1] - o.bob.z)
						if (!(S.flee > 0) && d < bd) (bd = d), (best = S)
					}
					if (best) (o.fish = best), (best.lure = [o.bob.x, o.bob.z]), (o.state = "approach"), (o.t = 0)
				}
				break
			case "approach":
				if (!f || f.flee > 0 || o.t > 22) {
					if (f) f.lure = null
					o.fish = null
					o.state = "wait"
					o.t = 0
					o.waitFor = C.angler.patience * (0.8 + rand())
					break
				}
				if (head && Math.hypot(head[0] - o.bob.x, head[1] - o.bob.z) < 0.42) (o.state = "nibble"), (o.t = 0), (o.nib = 0)
				break
			case "nibble": {
				const at = [0.35, 1, 1.55]
				for (const s of at) {
					const u = (o.t - s) / 0.22
					if (u > 0 && u < 1) {
						const dip = 0.025 * Math.sin(Math.PI * u)
						bobY -= dip
						heave -= dip
					}
				}
				if (o.nib < at.length && o.t > at[o.nib]) (ring(o.bob.x, o.bob.z, 1.3), (bendTo = 0.06), o.nib++)
				if (f && f.flee > 0) {
					f.lure = null
					o.fish = null
					o.state = "wait"
					o.t = 0
					o.waitFor = C.angler.patience * (0.6 + rand() * 0.8)
				} else if (o.t > 2.1) (o.state = "bite"), (o.t = 0), poke(o.bob.x, o.bob.z, 0.09, -0.08)
				break
			}
			case "bite":
				bobY = -0.14 * ease(Math.min(1, o.t / 0.25))
				if (head) (o.bob.x += (head[0] - o.bob.x) * Math.min(1, dt * 3)), (o.bob.z += (head[1] - o.bob.z) * Math.min(1, dt * 3))
				bendTo = 0.45
				slackTo = 0
				pitchTo = rest.pitch - 0.05
				if (o.t > 0.55) (o.state = "strike"), (o.t = 0)
				break
			case "strike":
				bobY = -0.14
				pitchTo = rest.pitch + 0.6
				bendTo = 0.75
				slackTo = 0
				if (o.t > 0.4) {
					if (f) (f.lure = null), (f.flee = 1.8), (f.scared = [o.bob.x - Math.cos(rest.yaw), o.bob.z - Math.sin(rest.yaw)])
					o.fish = null
					splashAt(o.bob.x, o.bob.z, 0.12, -0.14)
					scare(o.bob.x, o.bob.z)
					o.state = "release"
					o.t = 0
					o.bobV = 0.9
				}
				break
			case "release":
				pitchTo = rest.pitch + 0.35 * Math.max(0, 1 - o.t / 1.6)
				bendTo = 0
				if (o.t > 2.6) reel()
				break
			case "back": {
				const s = ease(Math.min(1, o.t / 0.75))
				o.pitch = o.from.pitch + (rest.pitch + 1.95 - o.from.pitch) * s
				o.yaw = o.from.yaw + (rest.yaw - 0.25 - o.from.yaw) * s
				pitchTo = o.pitch
				yawTo = o.yaw
				bendTo = -0.15 * Math.sin(Math.PI * s)
				slackTo = 0.15
				const tp = rodPts[RN - 1]
				o.bob.x += (tp.x - o.bob.x) * Math.min(1, dt * 6)
				o.bob.z += (tp.z - o.bob.z) * Math.min(1, dt * 6)
				bobY = Math.max(heightAt(o.bob.x, o.bob.z), tp.y - 0.55 * s)
				if (o.t < dt * 1.5) poke(o.bob.x, o.bob.z, 0.06, 0.04)
				if (o.t > 0.8) (o.state = "forward"), (o.t = 0), (o.to = castSpot())
				break
			}
			case "forward": {
				const s = ease(Math.min(1, o.t / 0.32))
				o.pitch = rest.pitch + 1.95 - 2 * s
				o.yaw = rest.yaw - 0.25 + 0.25 * s + (Math.atan2(o.to.z - grip.z, o.to.x - grip.x) - rest.yaw) * s
				pitchTo = o.pitch
				yawTo = o.yaw
				bendTo = 0.35 * Math.sin(Math.PI * s)
				slackTo = 0.2
				const tp = rodPts[RN - 1]
				if (!o.castFrom && s > 0.45) o.castFrom = tp.clone()
				if (o.castFrom) {
					const u = Math.min(1, (o.t - 0.15) / 0.85), a = o.castFrom, b = o.to
					o.bob.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u)
					bobY = a.y * (1 - u) + 1.3 * 4 * u * (1 - u)
					if (u >= 1) {
						splashAt(b.x, b.z, 0.14, -0.1)
						ring(b.x, b.z, 1.6)
						o.castFrom = null
						o.state = "settle"
						o.t = 0
					}
				} else (o.bob.x += (tp.x - o.bob.x) * 0.5), (o.bob.z += (tp.z - o.bob.z) * 0.5), (bobY = tp.y - 0.4)
				break
			}
			case "settle":
				slackTo = 1
				o.ring = 0.8
				if (o.t > 0.7) (o.state = "wait"), (o.t = 0), (o.waitFor = C.angler.patience * (0.8 + rand() * 1.2))
				break
		}
		if (o.state !== "back" && o.state !== "forward") {
			;[o.pitch, o.pitchV] = spring(o.pitch, o.pitchV, pitchTo, 60, 9)
			o.yaw += (yawTo - o.yaw) * Math.min(1, dt * 3)
		}
		;[o.bend, o.bendV] = spring(o.bend, o.bendV, bendTo, 140, 7)
		o.slack += (slackTo - o.slack) * Math.min(1, dt * (slackTo > o.slack ? 1.5 : 8))
		if (o.state === "release") {
			o.bobV -= dt * 9
			o.bob.y += o.bobV * dt
			if (o.bob.y > bobY) (o.bob.y = bobY), (o.bobV *= -0.25)
		} else o.bob.y = bobY
		const afloat = o.state === "wait" || o.state === "approach" || o.state === "nibble" || o.state === "settle"
		const drive = afloat ? heave : 0
		if (afloat) poke(o.bob.x, o.bob.z, 0.15, -(drive - o.drive) * 4)
		o.drive = drive
		const wetK = o.state === "back" || o.state === "forward" ? 0 : clamp(1 - Math.abs(o.bob.y) / 0.05, 0, 1)
		waterMat.uniforms.uBob.value.set(o.bob.x, o.bob.z, BOB.r * HT * 0.9, wetK)
		const look = Math.atan2(o.bob.z - grip.z, o.bob.x - grip.x) - Math.atan2(bobRest.z - grip.z, bobRest.x - grip.x)
		const hatTo = clamp(look * 0.5, -0.3, 0.3) + 0.025 * Math.sin(T * 0.37) + (o.state === "strike" ? 0.08 : 0)
		o.hat += (hatTo - o.hat) * Math.min(1, dt * 2.5)
		hat.rotation.y = -o.hat
		;hat.material.uniforms.uAng.value = -o.hat
		layRod()
		layLine()
		bob.position.set(o.bob.x, o.bob.y, o.bob.z)
		const under = o.bob.y < -0.02
		bob.layers.set(under ? L_UNDER : L_TOP)
		const bu = bob.material.uniforms
		bu.uFade.value = under ? 0.55 : 1
		bu.uGraded.value = under ? 0 : 1
	}
	;[-5.6, -4.4, -3.1, -2, -1, -0.2].forEach((a) => ring(bobRest.x, bobRest.z, 0.5, a))

	// ---- pointer
	const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
	let ptrX = 0, ptrY = 0, ptrMoved = false, ptrIn = false
	const taps = []
	function toWater(cx, cy) {
		const r = root.getBoundingClientRect()
		if (!r.width || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null
		ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
		ray.setFromCamera(ndc, cam)
		return ray.ray.intersectPlane(plane, hit)
	}
	const onMove = (ev) => {
		ptrX = ev.clientX
		ptrY = ev.clientY
		ptrMoved = true
		ptrIn = true
		wake()
	}
	const onLeave = (ev) => {
		if (ev.type === "pointerup" && ev.pointerType === "mouse") return
		ptrIn = false
		hand.on = false
	}
	const onDown = (ev) => {
		if (ev.button !== 0) return
		taps.push([ev.clientX, ev.clientY])
		ptrX = ev.clientX
		ptrY = ev.clientY
		ptrMoved = true
		ptrIn = true
		wake()
	}
	root.addEventListener("pointermove", onMove)
	root.addEventListener("pointerdown", onDown)
	root.addEventListener("pointerleave", onLeave)
	root.addEventListener("pointercancel", onLeave)
	root.addEventListener("pointerup", onLeave)
	const hatAt = atH(HAT.c[0], HAT.c[1], 0.64)
	function tapAt(x, z) {
		const C = cfg()
		if (C.angler.show && C.shore.dock && Math.hypot(x - hatAt.x, z - hatAt.z) < 1.25 && (st.state === "wait" || st.state === "approach" || st.state === "nibble")) {
			reel()
			return
		}
		if (!C.touch.splash || wet(x, z) < 0.5) return
		const s = C.touch.strength
		splashAt(x, z, 0.11, -0.16 * s)
		scare(x, z)
		for (const f of floats) {
			if (!f.show) continue
			const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) + 1e-4
			if (d < f.r + 0.9) {
				const p = (1 - d / (f.r + 0.9)) * 1.1 * s
				f.vx += (dx / d) * p
				f.vz += (dz / d) * p
				f.va += (((f.i * 0.618) % 1) - 0.5) * p * 2
			}
		}
	}

	// ---- sizing, camera and bake
	let W = 1, H = 1, shown = 1, quality = 1, dirtyBake = true, pxW = 0.01
	const buf = new THREE.Vector2()
	const corner = new THREE.Vector3(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -n)
	function frameCamera() {
		const C = cfg(), pl = C.placement, aspect = W / H
		const Hv = aspect >= REF_ASPECT ? e : i / aspect
		pxW = Hv / Math.max(1, buf.y)
		const tilt = (clamp(pl.tilt, -45, 45) * Math.PI) / 180, ang = (pl.angle * Math.PI) / 180
		cam.fov = (2 * Math.atan(Hv / 2 / t) * 180) / Math.PI
		cam.aspect = aspect
		cam.position.set(0, t * Math.cos(tilt), t * Math.sin(tilt))
		cam.up.set(-Math.sin(ang), 0, -Math.cos(ang))
		cam.lookAt(0, 0, 0)
		cam.setViewOffset(W, H, (-pl.x / 100) * W, (-pl.y / 100) * H, W, H)
		cam.updateProjectionMatrix()
		cam.updateMatrixWorld(true)
		const ax = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), ay = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
		waterMat.uniforms.uCamAxes.value.set(ax.x, ax.z, ay.x, ay.z)
		// what the floor shows, in plate space; rebake when it leaves the baked rect
		let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9
		for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
			ndc.set(cx, cy)
			ray.setFromCamera(ndc, cam)
			if (!ray.ray.intersectPlane(floorPlane, corner)) continue
			for (const k of [kFloor, 1]) {
				x0 = Math.min(x0, corner.x * k)
				x1 = Math.max(x1, corner.x * k)
				z0 = Math.min(z0, corner.z * k)
				z1 = Math.max(z1, corner.z * k)
			}
		}
		const lim = 60
		x0 = Math.max(x0, -lim)
		z0 = Math.max(z0, -lim)
		x1 = Math.min(x1, lim)
		z1 = Math.min(z1, lim)
		const inside = x0 >= rect.x && z0 >= rect.y && x1 <= rect.x + rect.z && z1 <= rect.y + rect.w
		// screen pixels per unit; rebake only when that drifts well away from the bake's
		const density = buf.y / Hv
		if (!inside || density > bakedDensity * 1.02 || density < bakedDensity * 0.6) {
			const mx = (x1 - x0) * 0.04, mz = (z1 - z0) * 0.04
			rect.set(x0 - mx, z0 - mz, x1 - x0 + 2 * mx, z1 - z0 + 2 * mz)
			bakedDensity = density * 1.12
			dirtyBake = true
		}
	}
	let bakedDensity = 0
	function bake() {
		const density = bakedDensity
		let bw = Math.ceil(rect.z * density), bh = Math.ceil(rect.w * density)
		const cap = Math.min(1, 4096 / Math.max(bw, bh), Math.sqrt(6e6 / (bw * bh)))
		bw = Math.max(16, Math.floor(bw * cap))
		bh = Math.max(16, Math.floor(bh * cap))
		bakeRT.setSize(bw, bh)
		bakeMat.uniforms.uPx.value = rect.z / HT / bw
		renderer.setRenderTarget(bakeRT)
		renderer.render(bakeScene, bakeCam)
		renderer.setRenderTarget(null)
		dirtyBake = false
	}
	function resize() {
		const C = cfg()
		const pr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, C.advanced.pixelRatio) * quality * clamp(shown, 1, 2))
		const cap = Math.min(pr, Math.sqrt(4.2e6 / (W * H)))
		renderer.setPixelRatio(Math.max(0.5, cap))
		renderer.setSize(W, H, false)
		renderer.getDrawingBufferSize(buf)
		underRT.setSize(buf.x, buf.y)
		waterMat.uniforms.uRes.value.copy(buf)
		frameCamera()
		wake()
	}
	const ro = new ResizeObserver(() => {
		const w = root.clientWidth, h = root.clientHeight
		if (!w || !h) return
		const r = root.getBoundingClientRect()
		W = w
		H = h
		shown = r.width / w
		resize()
	})
	ro.observe(root)
	W = Math.max(1, root.clientWidth)
	H = Math.max(1, root.clientHeight)
	resize()

	// ---- config → uniforms
	let lastCount = -1, lastShow = true, placeKey = ""
	function apply() {
		const C = cfg(), wu = waterMat.uniforms
		wu.uRipples.value = C.water.ripples
		wu.uGlints.value = C.water.glints
		wu.uCrests.value = C.water.crests
		wu.uShimmer.value = C.reduced ? 0 : C.water.shimmer
		wu.uRingSpeed.value = C.advanced.ringSpeed
		wu.uGlintPow.value = C.advanced.glintPower
		color(C.water.tint, wu.uWaterT.value)
		color(C.water.crestColor, wu.uCrestC.value)
		color(C.water.sunColor, wu.uSunC.value)
		const pu = plateMat.uniforms
		pu.uShadowK.value = C.shore.shadows
		pu.uSoft.value = C.shore.softness
		color(C.shore.shadowColor, pu.uShade.value)
		color(C.shore.rockTint, pu.uRockT.value)
		color(C.shore.dockTint, pu.uDockT.value)
		color(C.koi.tint, fishTint)
		color(C.floats.padTint, tints.pad.value)
		color(C.floats.lotusTint, tints.lotus.value)
		color(C.floats.leafTint, tints.leaf.value)
		color(C.angler.tint, tintMan.value)
		color(C.angler.rodTint, tintRod.value)
		color(C.angler.bobTint, tintBob.value)
		color(C.angler.lineColor, lineMat.uniforms.uColor.value)
		grade.uExposure.value = C.look.exposure
		grade.uWarmth.value = C.look.warmth
		grade.uSat.value = C.look.saturation
		const count = C.koi.show ? clamp(Math.round(C.koi.count), 0, all.length) : 0
		if (count !== lastCount) {
			lastCount = count
			fishes = all.slice(0, count)
			if (fishes.length) assignLanes()
			all.forEach((f, k) => {
				const on = k < count
				f.mesh.visible = f.cast.visible = on
				if (!on && st.fish === f) {
					f.lure = null
					st.fish = null
					if (st.state === "approach" || st.state === "nibble") (st.state = "wait"), (st.t = 0)
				}
			})
		}
		for (const f of floats) {
			f.show = f.k === 2 ? C.floats.leaves : C.floats.pads
			f.mesh.visible = f.cast.visible = f.show
		}
		if (C.shore.dock !== dockOn) {
			dockOn = C.shore.dock
			mapDistance()
			mapDry()
			bakeMat.uniforms.uDock.value = plateMat.uniforms.uDock.value = dockOn ? 1 : 0
			dirtyBake = true
		}
		const anglerOn = C.angler.show && dockOn
		if (anglerOn !== lastShow) {
			lastShow = anglerOn
			rig.forEach((m) => (m.visible = anglerOn))
			if (!anglerOn) waterMat.uniforms.uBob.value.w = 0
			if (!anglerOn && st.fish) (st.fish.lure = null), (st.fish = null), (st.state = "wait"), (st.t = 0)
		}
		if (!C.touch.follow) hand.on = false
		const pk = JSON.stringify(C.placement)
		if (pk !== placeKey) (placeKey = pk), frameCamera()
		wake()
	}

	// ---- loop
	const perf = { frames: 0, time: 0, calm: 0 }
	function adapt(dt) {
		perf.frames++
		perf.time += dt
		if (perf.frames < 45) return
		const avg = perf.time / perf.frames
		perf.frames = 0
		perf.time = 0
		if (avg > 0.021 && quality > 0.6) (quality = Math.max(0.6, quality - 0.15)), (perf.calm = 0), resize()
		else if (avg < 0.0175 && quality < 1 && ++perf.calm > 4) (quality = Math.min(1, quality + 0.1)), (perf.calm = 0), resize()
	}
	function simulate(dt) {
		const C = cfg()
		time += dt
		const T = time
		if (ptrMoved && ptrIn) {
			ptrMoved = false
			const p = C.touch.follow ? toWater(ptrX, ptrY) : null
			if (!p) hand.on = false
			else {
				if (!hand.on) (hand.px = p.x), (hand.pz = p.z)
				hand.x = p.x
				hand.z = p.z
				hand.on = true
			}
		}
		while (taps.length) {
			const [cx, cy] = taps.shift()
			const p = toWater(cx, cy)
			if (p) tapAt(p.x, p.z)
		}
		if (hand.on) {
			const vx = (hand.x - hand.px) / Math.max(dt, 1e-3), vz = (hand.z - hand.pz) / Math.max(dt, 1e-3)
			hand.vx = lerp(hand.vx, vx, 0.4)
			hand.vz = lerp(hand.vz, vz, 0.4)
			const d = Math.hypot(hand.x - hand.px, hand.z - hand.pz), steps = Math.ceil(d / 0.06)
			for (let k = 1; k <= steps; k++) {
				const s = k / steps
				poke(lerp(hand.px, hand.x, s), lerp(hand.pz, hand.z, s), 0.13, -Math.min(d / steps, 0.06) * 0.22 * C.touch.wake)
			}
			hand.px = hand.x
			hand.pz = hand.z
		}
		if (C.water.drips && !C.reduced && time > nextDrip) {
			for (let k = 0; k < 8; k++) {
				const x = (rand() - 0.5) * 12, z = (rand() - 0.5) * 6.5
				if (wet(x, z) > 0.5) {
					splashAt(x, z, 0.06, -0.035)
					break
				}
			}
			nextDrip = time + C.water.dripEvery * (0.6 + rand() * 0.8)
		}
		for (acc += dt; acc > 1 / 45; acc -= 1 / 45) waveStep()
		stepFloats(dt, T)
		stepFish(dt, T)
		clock.t = T
		if (C.angler.show && C.shore.dock) stepAngler(dt, T)
	}
	function draw() {
		if (dirtyBake) bake()
		packWaves()
		waterMat.uniforms.uTime.value = time
		renderer.setRenderTarget(shadowRT)
		renderer.setClearColor(0x000000, 1)
		renderer.clear()
		renderer.render(scene, sunCam)
		cam.layers.set(L_UNDER)
		renderer.setRenderTarget(underRT)
		renderer.render(scene, cam)
		cam.layers.set(L_TOP)
		renderer.setRenderTarget(null)
		renderer.render(scene, cam)
		if (!ready) (ready = true), onReady()
	}
	const alive = () => {
		const C = cfg()
		return (C.koi.show && C.koi.count > 0) || (C.angler.show && C.shore.dock) || (C.water.shimmer > 0 && !C.reduced) || (C.water.drips && !C.reduced) || waveMax > 2e-4 || rings.some((r) => time - r.z < 7 && r.w > 0)
	}
	// Full rate while anything moves; once only the maple leaves are left drifting
	// (about a pixel a second) a 12 fps tick carries them; with nothing left, stop.
	function frame(now) {
		raf = 0
		if (!running) return
		if (now - prevDraw < (slow ? 1000 / 12 : 1000 / 62)) {
			raf = requestAnimationFrame(frame)
			return
		}
		const dt = Math.min(slow ? 0.1 : 0.05, Math.max(0, (now - last) / 1000))
		last = now
		prevDraw = now
		if (!slow) adapt(dt)
		simulate(dt)
		draw()
		if (alive()) (slow = false), (raf = requestAnimationFrame(frame))
		else if (cfg().floats.leaves) (slow = true), (raf = requestAnimationFrame(frame))
		else running = false
	}
	function wake() {
		slow = false
		if (!visible || document.hidden || externalPaused || running) {
			if (running && !raf) raf = requestAnimationFrame(frame)
			return
		}
		running = true
		last = performance.now()
		raf = requestAnimationFrame(frame)
	}
	function sleep() {
		running = false
		if (raf) cancelAnimationFrame(raf)
		raf = 0
	}
	const io = new IntersectionObserver((en) => {
		visible = en.some((x) => x.isIntersecting)
		if (visible && !externalPaused) wake()
		else sleep()
	})
	io.observe(root)
	const onVis = () => (document.hidden || externalPaused ? sleep() : wake())
	document.addEventListener("visibilitychange", onVis)
	const onLostCtx = (ev) => {
		ev.preventDefault()
		sleep()
		visible = false
		onLost()
	}
	canvas.addEventListener("webglcontextlost", onLostCtx)

	apply()
	draw()
	wake()

	return {
		stop: () => {
			sleep()
			ro.disconnect()
			io.disconnect()
			document.removeEventListener("visibilitychange", onVis)
			canvas.removeEventListener("webglcontextlost", onLostCtx)
			root.removeEventListener("pointermove", onMove)
			root.removeEventListener("pointerdown", onDown)
			root.removeEventListener("pointerleave", onLeave)
			root.removeEventListener("pointercancel", onLeave)
			root.removeEventListener("pointerup", onLeave)
			for (const d of disposables) d.dispose()
			renderer.dispose()
		},
		apply,
		setPointer(u, v, over) {
			const r = root.getBoundingClientRect();
			if (!over || !r.width || !r.height) { ptrIn = false; hand.on = false; return; }
			ptrX = r.left + clamp(Number(u), 0, 1) * r.width;
			ptrY = r.top + clamp(Number(v), 0, 1) * r.height;
			ptrMoved = true;
			ptrIn = true;
			wake();
		},
		setPaused(p) {
			externalPaused = Boolean(p);
			if (externalPaused) sleep();
			else wake();
		},
		replay() {
			splashAt(0, 0, 0.14, -0.14);
			if (cfg().angler.show && cfg().shore.dock && (st.state === "wait" || st.state === "approach" || st.state === "nibble")) reel();
			wake();
		},
	}
}

// ── Standalone wallpaper bootstrap + WallpaperAPI ──────────────────────

const PRESET_DEFAULTS = {
	koi: 9,
	koiSpeed: 0.53,
	background: "#7fb9ab",
	dock: true,
	angler: true,
	fishing: true,
	biteAfter: 20,
	lilyPads: true,
	leaves: true,
	water: { ...DEFAULT_WATER },
	shadows: { ...DEFAULT_SHADOWS },
	colors: { ...DEFAULT_COLORS },
	touch: { ...DEFAULT_TOUCH },
	placement: { ...DEFAULT_PLACEMENT },
	advanced: { ...DEFAULT_ADVANCED },
};

function toEngineConfig(raw, reduced) {
	const w = { ...DEFAULT_WATER, ...(raw.water || {}) };
	const sh = { ...DEFAULT_SHADOWS, ...(raw.shadows || {}) };
	const co = { ...DEFAULT_COLORS, ...(raw.colors || {}) };
	const tc = { ...DEFAULT_TOUCH, ...(raw.touch || {}) };
	const koiCount = Math.max(0, Math.min(9, Number(raw.koi ?? 9)));
	return {
		koi: { show: koiCount > 0, count: Math.max(1, koiCount), speed: Number(raw.koiSpeed ?? 0.53), shy: tc.shy, kiss: w.kisses, tint: co.koi },
		water: { ripples: w.ripples, glints: w.glints, crests: w.crests, shimmer: w.shimmer, drips: w.drips, dripEvery: w.dripEvery, tint: w.tint, crestColor: w.crestColor, sunColor: w.sunColor },
		floats: { pads: Boolean(raw.lilyPads), leaves: Boolean(raw.leaves), drift: tc.push, padTint: co.pads, lotusTint: co.lotus, leafTint: co.leaves },
		shore: { shadows: sh.strength, softness: sh.softness, shadowColor: sh.color, rockTint: co.rocks, dock: Boolean(raw.dock), dockTint: co.dock },
		angler: { show: Boolean(raw.angler), fishing: Boolean(raw.fishing), patience: Number(raw.biteAfter ?? 20), tint: co.angler, rodTint: co.rod, lineColor: co.line, bobTint: co.float },
		touch: { follow: tc.follow, wake: tc.wake, splash: tc.splash, strength: tc.strength },
		look: { exposure: co.brightness, warmth: co.warmth, saturation: co.saturation },
		placement: { ...DEFAULT_PLACEMENT, ...(raw.placement || {}) },
		advanced: { ...DEFAULT_ADVANCED, ...(raw.advanced || {}) },
		reduced,
	};
}

function boot() {
	const root = document.getElementById("root");
	const canvas = document.getElementById("canvas");
	if (!root || !canvas) return;

	const rawCfg = structuredClone(PRESET_DEFAULTS);
	const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
	let reduced = Boolean(mq && mq.matches);
	const cfgRef = { current: toEngineConfig(rawCfg, reduced) };

	const pond = runPond(
		canvas,
		root,
		cfgRef,
		() => canvas.classList.add("ready"),
		() => canvas.classList.remove("ready")
	);

	if (mq && mq.addEventListener) {
		mq.addEventListener("change", () => {
			reduced = mq.matches;
			cfgRef.current = toEngineConfig(rawCfg, reduced);
			pond.apply();
		});
	}

	const api = {
		setConfig(patch) {
			if (!patch || typeof patch !== "object") return;
			for (const [k, v] of Object.entries(patch)) {
				if (v && typeof v === "object" && rawCfg[k] && typeof rawCfg[k] === "object") {
					Object.assign(rawCfg[k], v);
				} else if (v !== undefined) {
					rawCfg[k] = v;
				}
			}
			root.style.background = rawCfg.background || "#7fb9ab";
			cfgRef.current = toEngineConfig(rawCfg, reduced);
			pond.apply();
		},
		getConfig() {
			return rawCfg;
		},
		setPointer(u, v, over) {
			pond.setPointer(u, v, over);
		},
		setPaused(paused) {
			pond.setPaused(paused);
		},
		replay() {
			pond.replay();
		},
		reset() {
			Object.assign(rawCfg, structuredClone(PRESET_DEFAULTS));
			root.style.background = rawCfg.background;
			cfgRef.current = toEngineConfig(rawCfg, reduced);
			pond.apply();
		},
	};
	window.WallpaperAPI = api;
	window.PlushAPI = api;
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", boot);
} else {
	boot();
}
