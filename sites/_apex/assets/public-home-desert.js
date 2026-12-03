/* Public Home only. The v6 desert micro-animation: original bird
 * contours, refined mesas, circular trajectories and a 600 ms transition.
 * Preserve the native button, reduced-motion behavior and route isolation. */
if(!document.body.hasAttribute("data-studio-preview")){
  const button=document.createElement("button");
  button.type="button";
  button.id="public-desert-button";
  const DURATION=600, HOME={x:72,y:53};
  const birdArtwork=["M881.9 851.5C883.3 852.4 885.1 852.2 886.7 852.8C912.2 857.4 947.6 870.8 946.6 902.1C946.7 902.7 946.8 903.3 947 903.8C947.5 903.6 948 903.4 948.5 903.2C969.7 882.4 1002.2 882.7 1029.5 887C1033 888 1036.7 888.5 1040.2 889.6C1040.8 889.6 1041.5 889.6 1042.1 889.6C1041.4 889 1040.7 888.4 1039.8 888.1C1015.1 876.4 986.5 869.5 959.5 876.9C943.6 853.9 913.7 849.3 887.7 850.5C885.8 851.1 883.7 850.7 881.9 851.5Z","M853.6 769.5C854.1 769.8 854.6 770.1 855.1 770.3C870.3 767.9 886.8 774.4 895.3 787.4C895.8 787.8 896.3 788.1 896.7 788.5C904.9 783.3 914.2 779.7 923.9 779.4C931.5 780.2 939.2 782.3 945.3 787.1C945.8 787.3 946.4 787.4 946.9 787.6C946.6 787.1 946.4 786.6 946.1 786C935.3 771.4 914.8 762.7 899.4 776.1C898.8 776.2 898.3 776.4 897.7 776.6C892.8 769.4 885.7 762.1 876.5 761.7C875.3 761 873.8 761.3 872.5 761.2C871.9 761.4 871.3 761.6 870.7 761.8C864.3 762.3 858.6 765.7 853.6 769.5Z"];
  const birdGeometry=[{px:947,py:903.8,x:119,y:34,scale:.205},{px:896.7,py:788.5,x:151,y:17,scale:.255}];
  button.innerHTML="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 220 100\" preserveAspectRatio=\"xMinYMax meet\" aria-hidden=\"true\" focusable=\"false\">\n    <title>Interactive desert: day and night</title>\n    <desc>Activate to exchange the sun and crescent moon while two birds flap their wings.</desc>\n    <defs>\n      <mask id=\"public-desert-sky\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"220\" height=\"100\">\n        <rect width=\"220\" height=\"100\" fill=\"white\"/>\n        <path d=\"M0 88 Q0 84 5 84 Q16 87 23 79 L28 62 Q30 56 35 55 H42 Q46 55 47.5 59 L53 76 Q55 84 64 85 H84 Q93 85 98 80 L106 73 Q109 70 113 72 L125 84 Q128 87 134 86 L147 83 Q152 82 156 73 L166 42 Q168 37 173 37 H188 Q193 37 194.5 42 L203 74 Q206 82 214 82 Q220 82 220 88 V92 Q220 100 212 100 H8 Q0 100 0 92 Z\" fill=\"black\" stroke=\"black\" stroke-width=\"4.5\" stroke-linejoin=\"round\"/>\n      </mask>\n      <mask id=\"public-desert-bird-inversion\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"220\" height=\"100\">\n        <rect width=\"220\" height=\"100\" fill=\"black\"/>\n        <use href=\"#public-desert-celestial\" fill=\"white\" style=\"color:white\"/>\n      </mask>\n    </defs>\n    <g mask=\"url(#public-desert-sky)\" fill=\"currentColor\" id=\"public-desert-celestial\">\n      <g data-body=\"sun\" id=\"public-desert-sun\"><circle r=\"26\"/></g>\n      <g data-body=\"moon\" id=\"public-desert-moon\" visibility=\"hidden\"><path d=\"M11 -23.56 A26 26 0 1 0 11 23.56 A24 24 0 0 1 11 -23.56Z\"/></g>\n    </g>\n    <path d=\"M0 88 Q0 84 5 84 Q16 87 23 79 L28 62 Q30 56 35 55 H42 Q46 55 47.5 59 L53 76 Q55 84 64 85 H84 Q93 85 98 80 L106 73 Q109 70 113 72 L125 84 Q128 87 134 86 L147 83 Q152 82 156 73 L166 42 Q168 37 173 37 H188 Q193 37 194.5 42 L203 74 Q206 82 214 82 Q220 82 220 88 V92 Q220 100 212 100 H8 Q0 100 0 92 Z\" fill=\"currentColor\"/>\n    <g fill=\"currentColor\" id=\"public-desert-birds\"><path data-bird=\"0\"/><path data-bird=\"1\"/></g>\n    <use href=\"#public-desert-birds\" mask=\"url(#public-desert-bird-inversion)\" style=\"color:#0a0a0a\"/>\n  </svg>";
  document.body.append(button);
  const bodies={sun:button.querySelector('[data-body=sun]'),moon:button.querySelector('[data-body=moon]')};
  const birds=[...button.querySelectorAll('[data-bird]')];
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>x*x*(3-2*x);
  const lerp=(a,b,t)=>a+(b-a)*t;
  function celestial(node,x,y,s){
    node.setAttribute('transform','translate('+x.toFixed(4)+' '+y.toFixed(4)+') scale('+s.toFixed(5)+')');
  }
  function drawBirds(t){
    const envelope=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.65);
    birdGeometry.forEach((b,i)=>{
      const w=Math.sin(2*Math.PI*(1.15*t+i*.16))*envelope;
      const angle=.30*w;
      const d=(t===0||t===1)?birdArtwork[i]:birdArtwork[i].replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g,(_,x,y)=>{
        const dx=Number(x)-b.px;
        return (b.px+dx*Math.cos(angle)).toFixed(3)+' '+(Number(y)+Math.abs(dx)*Math.sin(angle)).toFixed(3);
      });
      birds[i].setAttribute('d',d);
      birds[i].setAttribute('transform','translate('+b.x+' '+b.y+') scale('+b.scale+') translate('+(-b.px)+' '+(-b.py)+')');
    });
  }
  let active='sun',running=false;
  function settle(next){
    active=next;running=false;
    for(const name of ['sun','moon']){
      bodies[name].setAttribute('visibility',name===active?'visible':'hidden');
      celestial(bodies[name],HOME.x,HOME.y,1);
    }
    drawBirds(0);
    button.dataset.state=active==='sun'?'day':'night';
    button.setAttribute('aria-pressed',String(active==='moon'));
    button.setAttribute('aria-label',active==='sun'?'Desert scene, daytime. Activate to change to night.':'Desert scene, nighttime. Activate to change to day.');
    button.removeAttribute('aria-busy');
  }
  function arcPoint(cx,cy,r,a0,a1,t){
    const a=lerp(a0,a1,t);
    return {x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)};
  }
  function draw(t,from,to){
    const out=ease(clamp(t/.9)),inn=ease(clamp((t-.06)/.94));
    const outArc=arcPoint(126,85,62.8,-2.606,-0.05,out);
    const inArc=arcPoint(27,57,45.2,1.18,-0.089,inn);
    celestial(bodies[from],outArc.x,outArc.y,lerp(1,.25,out));
    celestial(bodies[to],inArc.x,inArc.y,lerp(.94,1,inn));
    drawBirds(t);
  }
  function toggle(){
    if(running)return;
    const from=active,to=active==='sun'?'moon':'sun';
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){settle(to);return;}
    running=true;
    button.dataset.state='transitioning';
    button.setAttribute('aria-busy','true');
    bodies[to].setAttribute('visibility','visible');
    draw(0,from,to);
    const start=performance.now();
    function frame(now){
      const t=clamp((now-start)/DURATION);
      draw(t,from,to);
      if(t<1)requestAnimationFrame(frame);else settle(to);
    }
    requestAnimationFrame(frame);
  }
  button.addEventListener('click',toggle);
  settle('sun');
}
