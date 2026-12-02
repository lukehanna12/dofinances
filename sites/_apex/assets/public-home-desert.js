/* Public Home only. Original desert-scene-interactive-v4 vector artwork and
 * arc-length animation. The trimmed viewBox covers its full visible motion
 * envelope; the original geometry and one-second timing remain unchanged.
 * A native HTML button owns focus, keyboard activation and the full hit area. */
if(!document.body.hasAttribute("data-studio-preview")){
  const button=document.createElement("button");
  button.type="button";
  button.id="public-desert-button";
  button.innerHTML=String.raw`<svg xmlns="http://www.w3.org/2000/svg" viewBox="46.75 286 1717.514 1029.75" aria-hidden="true" focusable="false">
  <title>Interactive desert: day and night</title>
  <desc>Activate anywhere to exchange the sun and crescent moon while birds flap their wings.</desc>
  <defs>
    <path id="public-desert-terrain" d="M46.75 1315.75V1262.2C63 1268.5 79.4 1276.4 97.2 1276.8C98.5 1276.7 99.7 1276.1 101 1275.9C107.3 1273.3 111.7 1268 116.4 1263.4C120.3 1258.4 123.8 1253.1 126.9 1247.6C154.6 1193.6 159.2 1132.1 173.8 1074C174.3 1069.4 174.6 1064.7 176.4 1060.4C179.4 1053.7 187.7 1052.1 191.1 1045.8C192.3 1043.7 192 1041.3 192 1039C191.8 1037.6 191.4 1036.4 191.5 1035C186.6 1020.6 205.1 1018.8 210 1008.4C214.2 1001.6 216.6 993.9 217.9 986C223.2 948.7 210.4 912.2 212.2 875.1C212.7 872.8 212.7 870.3 214.5 868.6C215.7 868 216.7 867 218.1 867C220.7 866.8 223.4 866.8 226.1 867C254 871.8 278.7 887.9 306.5 892.9C310.6 891.6 314.6 889.9 318.8 889C320.5 888.9 322.2 889 323.8 888.9C327.9 888.4 331.7 890.4 334.5 893.3C343.7 908.2 337.4 926.8 343.1 942.8C343.7 945 343.7 947.4 344.1 949.7C344.2 953.3 344.1 957 344.1 960.7C340.5 1017.5 352.8 1078.4 392.6 1121.3C396.3 1126 400.4 1130.4 404.7 1134.6C409.8 1140.3 415.3 1145.6 419.9 1151.7C424.8 1157.6 427.2 1165.6 425.1 1173C425.6 1174.2 426.9 1173.5 427.7 1173.7C445.7 1171.2 464 1170.7 481.8 1167.7C482.2 1166.8 482.2 1165.8 482.3 1164.8C482.6 1132.7 510 1112.2 534.9 1097.2C537.4 1095.5 539.4 1093.2 541.7 1091.3C544.7 1088.1 547 1084.4 548.9 1080.6C550.8 1075.9 551.8 1071 552.5 1066.1C552.2 1063.1 553.3 1060.2 553 1057.1C553 1054.5 553 1051.8 553 1049.1C550.7 1022.5 567.5 997.6 596 998C597.9 997.4 599.9 997.4 601.9 997.4C606.5 996.8 611.1 996.6 615.7 995.7C621.2 994.4 626.7 992.5 630.6 988.2C632.4 986.2 633.4 983.7 634.7 981.4C640.7 965.6 644.9 949 651.4 933.4C662.7 914.8 684.4 905.8 705.2 903.4C720.8 901.8 736.3 904.7 751.5 908.1C753.1 908.7 754.4 909.7 755.8 910.6C762.3 916.5 765 925.2 767.7 933.3C778.3 971.3 778.8 1011.8 793.4 1048.8C795.2 1052.4 797 1055.9 799.2 1059.2C803.7 1065.5 809.9 1070.2 815.9 1074.8C819.2 1077.6 822.9 1080 826 1083C830.6 1087.3 835 1092.1 836.8 1098.3C841 1112 836.5 1126 836.7 1139.9C835.6 1147 835.8 1154.4 835.7 1161.8C835.6 1169.4 835.8 1177.1 837.6 1184.5C841.6 1218.1 874.3 1235.7 905.5 1234C908.8 1234.6 912.1 1234.7 915.5 1234.6C924.7 1235.2 934 1236 943.3 1236C989.3982 1238.5259 1040.1072 1238.4349 1082 1217.9228C1091.5026 1212.449 1100.4716 1205.5208 1108.69 1196.8C1111.75 1193.7 1114.81 1190.8 1117.615 1187.5C1123.055 1181.7 1128.58 1176 1133.765 1169.9C1140.395 1163.1 1146.685 1156 1153.4 1149.3C1162.665 1140.1 1172.355 1131.5 1182.895 1124.2C1191.31 1119 1200.32 1114.6 1209.925 1113.1C1216.98 1112.8 1224.12 1113.5 1231.175 1112.7C1233.81 1111.7 1236.615 1110.9 1238.91 1108.9C1250.81 1098 1246.9 1074.2 1262.03 1066.4C1290.76 1051.7 1325.95 1074.5 1352.64 1051.7C1354.51 1049.6 1356.295 1047.4 1357.825 1045C1361.055 1039.5 1362.925 1033.2 1363.86 1026.6C1365.534 940.9 1368.603 855.3 1376.415 770.2C1377.717 763 1378.182 755.7 1380.321 748.7C1383.483 742.5 1389.249 738.4 1395.387 736.2C1411.569 731.3 1428.774 735.3 1444.491 740.3C1445.328 740.7 1446.258 741.1 1446.816 741.9C1449.978 746.1 1450.908 751.5 1452.489 756.5C1453.977 764.3 1455 772.2 1456.209 780C1463.37 850.9 1462.905 922.5 1469.508 993.4C1470.531 999.6 1471.182 1005.8 1472.298 1012C1473.414 1017.5 1474.623 1023.1 1477.134 1028C1484.359 1037.6 1495.154 1041.7 1503.569 1049.5C1509.094 1054.2 1513.004 1061.1 1514.959 1068.8C1521.249 1093.4 1507.989 1129.5 1531.789 1144.6C1532.469 1137.1 1533.234 1129.4 1535.954 1122.4C1546.069 1085.4 1594.094 1093.1 1599.449 1129.6C1600.214 1133.5 1600.809 1137.4 1600.809 1141.4C1601.234 1146 1601.659 1150.6 1602.084 1155.2C1602.934 1160.4 1603.529 1165.9 1606.164 1170.3C1611.519 1178 1620.359 1175.2 1627.584 1175C1634.214 1175.9 1641.269 1178.8 1644.839 1185.9C1645.264 1186.8 1645.604 1187.8 1645.859 1188.7C1650.194 1210.9 1654.614 1233.4 1659.714 1255.5C1660.819 1258.5 1662.094 1261.5 1663.284 1264.5C1664.814 1266.9 1666.259 1269.4 1668.044 1271.5C1670.764 1274.4 1673.994 1276.6 1677.564 1277.7C1680.114 1278.4 1682.664 1278.1 1685.214 1278.2C1709.269 1273.6 1728.139 1253.5 1749.899 1242.2C1754.489 1239.7 1759.334 1237.7 1764.264 1236.5V1315.75"/>
    <mask id="public-desert-sky" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1920" mask-type="luminance">
      <rect width="1920" height="1313.75" fill="white"/>
      <use href="#public-desert-terrain" fill="black" stroke="black" stroke-width="84" stroke-linejoin="round"/>
    </mask>
    <g id="public-desert-celestial-geometry">
      <g id="public-desert-sun" transform="translate(477.95 955.3)"><circle r="351.25"/></g>
      <g id="public-desert-moon" transform="translate(477.95 955.3)" visibility="hidden"><path d="M146.0653 -319.4393A351.25 351.25 0 1 0 146.0653 319.4393A320 320 0 0 1 146.0653 -319.4393Z"/></g>
    </g>
    <g id="public-desert-bird-geometry" transform="translate(0 -175.64498)">
      <path id="public-desert-bird-0" d="M881.9 851.5C883.3 852.4 885.1 852.2 886.7 852.8C912.2 857.4 947.6 870.8 946.6 902.1C946.7 902.7 946.8 903.3 947 903.8C947.5 903.6 948 903.4 948.5 903.2C969.7 882.4 1002.2 882.7 1029.5 887C1033 888 1036.7 888.5 1040.2 889.6C1040.8 889.6 1041.5 889.6 1042.1 889.6C1041.4 889 1040.7 888.4 1039.8 888.1C1015.1 876.4 986.5 869.5 959.5 876.9C943.6 853.9 913.7 849.3 887.7 850.5C885.8 851.1 883.7 850.7 881.9 851.5Z"/>
      <path id="public-desert-bird-1" d="M853.6 769.5C854.1 769.8 854.6 770.1 855.1 770.3C870.3 767.9 886.8 774.4 895.3 787.4C895.8 787.8 896.3 788.1 896.7 788.5C904.9 783.3 914.2 779.7 923.9 779.4C931.5 780.2 939.2 782.3 945.3 787.1C945.8 787.3 946.4 787.4 946.9 787.6C946.6 787.1 946.4 786.6 946.1 786C935.3 771.4 914.8 762.7 899.4 776.1C898.8 776.2 898.3 776.4 897.7 776.6C892.8 769.4 885.7 762.1 876.5 761.7C875.3 761 873.8 761.3 872.5 761.2C871.9 761.4 871.3 761.6 870.7 761.8C864.3 762.3 858.6 765.7 853.6 769.5Z"/>
      <path id="public-desert-bird-2" d="M1017 771.5C1017.6 771.7 1018.1 772 1018.7 772.2C1030.3 774.1 1040.4 782.5 1044.2 793.6C1044.9 793.6 1045.5 793.5 1046.1 793.5C1057.8 789.8 1072 792.2 1079.6 802.5C1080 802.6 1080.4 802.7 1080.8 802.8C1077.2 790 1063 778.5 1049.5 785.2C1048.8 785.1 1048.2 785.1 1047.6 785C1043.6 770.5 1030.3 764.9 1017 771.5Z"/>
    </g>

    <path id="public-desert-exit-arc" d="M477.95 955.3C501.5136 670.92927 694.62 559.41975 1017.5259 534.30105C1404.5583 503.57691 1450 1010 1470 1295" fill="none"/>
    <path id="public-desert-entry-arc" d="M438.77277 1695C438.77277 1470 438.77277 1170 477.95 955.3" fill="none"/>
    <mask id="public-desert-bird-inversion" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1920" mask-type="luminance">
      <g mask="url(#public-desert-sky)"><use href="#public-desert-celestial-geometry" fill="white"/></g>
    </mask>
  </defs>
  <rect width="1920" height="1920" fill="transparent" pointer-events="all"/>
  <g fill="currentColor" pointer-events="none">
    <g mask="url(#public-desert-sky)"><use href="#public-desert-celestial-geometry"/></g>
    <use href="#public-desert-terrain"/>
    <use href="#public-desert-bird-geometry"/>
    <use href="#public-desert-bird-geometry" fill="#0a0a0a" mask="url(#public-desert-bird-inversion)"/>
  </g>
  
</svg>`;
  document.body.append(button);
  (function(){
  'use strict';
  const root=button;
  const $=id=>root.querySelector('#public-desert-'+id);
  const sun=$('sun'), moon=$('moon');
  const bodyNodes={sun,moon};
  const duration=1000; // milliseconds per complete day/night transition
  const home={x:477.95,y:955.3};
  // Paths remain in the original SVG coordinate system. Each is traversed by arc length.
  // Upper exit arc preserves horizontal geometry and raises the apex by the resting bird group height.
  // Entry rises from beneath the terrain with half the previous rightward travel; exit endpoint remains concealed.
  const exitArc=$('exit-arc');
  const entryArc=$('entry-arc');
  const exitLen=exitArc.getTotalLength();
  const entryLen=entryArc.getTotalLength();
  const birdPivots=[[947,903.8],[896.7,788.5],[1045,793.6]];
  const birds=birdPivots.map(([x,y],i)=>{
    const node=$('bird-'+i), original=node.getAttribute('d');
    return {node,original,x,y,phase:i*0.16};
  });
  let active='sun', running=false, frame=0;
  const next=()=>active==='sun'?'moon':'sun';
  function transform(node, x,y,s){
    node.setAttribute('transform',`translate(${x.toFixed(4)} ${y.toFixed(4)}) scale(${s.toFixed(6)})`);
  }
  function pointAt(path,len,t){
    const p=path.getPointAtLength(len*t);
    return [p.x,p.y];
  }
  function outgoing(t){
    const [x,y]=pointAt(exitArc,exitLen,t);
    const s=1-.7*t;
    return [x,y,s];
  }
  function rising(t){
    const [x,y]=pointAt(entryArc,entryLen,t);
    const s=1.06-.06*t;
    return [x,y,s];
  }
  function flap(t){
    if(t===0 || t===1){for(const b of birds)b.node.setAttribute('d',b.original);return;}
    const envelope=Math.pow(Math.sin(Math.PI*t),.65);
    for(const b of birds){
      const w=Math.sin(2*Math.PI*(1.85*t+b.phase))*envelope;
      // Bend wings about their original body notch; both contours are deformed
      // together, so the closed silhouette never splits or acquires a seam.
      const d=b.original.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g,(_,x,y)=>{
        const dx=Number(x)-b.x;
        const angle=.43*w;
        return `${(b.x+dx*Math.cos(angle)).toFixed(3)} ${(Number(y)+Math.abs(dx)*Math.sin(angle)).toFixed(3)}`;
      });
      b.node.setAttribute('d',d);
    }
  }
  function settle(which){
    active=which;
    for(const [name,node] of Object.entries(bodyNodes)){
      const visible=name===which;
      node.setAttribute('visibility',visible?'visible':'hidden');
      if(visible)transform(node,home.x,home.y,1);
    }
    flap(1);
    root.setAttribute('data-state',which==='sun'?'day':'night');
    root.setAttribute('aria-label',which==='sun'?'Desert scene, daytime. Activate to change to night.':'Desert scene, nighttime. Activate to change to day.');
    root.setAttribute('aria-pressed',which==='moon'?'true':'false');
    root.removeAttribute('aria-busy');
    running=false;
  }
  function draw(t,from,to){
    transform(bodyNodes[from],...outgoing(t));
    transform(bodyNodes[to],...rising(t));
    flap(t);
  }
  function toggle(){
    if(running)return;
    const from=active,to=next();
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){settle(to);return;}
    running=true;
    root.setAttribute('data-state','transitioning');
    root.setAttribute('aria-busy','true');
    bodyNodes[to].setAttribute('visibility','visible');
    draw(0,from,to);
    const start=performance.now();
    function step(now){
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      draw(t,from,to);
      if(t<1)frame=requestAnimationFrame(step);
      else settle(to);
    }
    frame=requestAnimationFrame(step);
  }
  root.addEventListener('click',toggle);
  settle('sun');
})();
}
