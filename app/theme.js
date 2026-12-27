(function(){
function settings(){try{return JSON.parse(localStorage.getItem("al-hashemi-settings-v1")||"{}")||{}}catch(e){return{}}}
function saveSettings(s){try{localStorage.setItem("al-hashemi-settings-v1",JSON.stringify(s))}catch(e){}}
function hexToHsl(hex){var m=/^#?([0-9a-f]{6})$/i.exec(hex||"");if(!m)return null;var n=parseInt(m[1],16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,h=0,sat=0;if(mx!==mn){var d=mx-mn;sat=l>0.5?d/(2-mx-mn):d/(mx+mn);if(mx===r)h=(g-b)/d+(g<b?6:0);else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60}return{h:h,s:sat*100,l:l*100}}
function hslHex(h,sat,li){
sat/=100;li/=100;
var c=(1-Math.abs(2*li-1))*sat,x=c*(1-Math.abs((h/60)%2-1)),m=li-c/2,r=0,g=0,b=0;
if(h<60){r=c;g=x}else if(h<120){r=x;g=c}else if(h<180){g=c;b=x}else if(h<240){g=x;b=c}else if(h<300){r=x;b=c}else{r=c;b=x}
function p(v){return Math.round((v+m)*255).toString(16).padStart(2,"0")}
return "#"+p(r)+p(g)+p(b);
}
function hslRgb(h,sat,li){
var hex=hslHex(h,sat,li),n=parseInt(hex.slice(1),16);
return [(n>>16)&255,(n>>8)&255,n&255];
}
function parseAnyColor(v){
if(!v)return null;
v=String(v).trim();
var hsl=hexToHsl(v);
if(hsl)return {h:hsl.h,s:hsl.s,l:hsl.l,hex:"#"+(/^#?([0-9a-f]{6})$/i.exec(v)[1].toLowerCase())};
var m=/^hsl\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%\s*\)$/i.exec(v);
if(m){var h=+m[1]%360,sat=+m[2],li=+m[3];return {h:h,s:sat,l:li,hex:hslHex(h,sat,li)}}
m=/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(v);
if(m){
var r=+m[1]/255,g=+m[2]/255,b=+m[3]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,hh=0,ss=0;
if(mx!==mn){var d=mx-mn;ss=l>0.5?d/(2-mx-mn):d/(mx+mn);
if(mx===r)hh=(g-b)/d+(g<b?6:0);else if(mx===g)hh=(b-r)/d+2;else hh=(r-g)/d+4;hh*=60}
return {h:hh,s:ss*100,l:l*100,hex:hslHex(hh,ss*100,l*100)};
}
return null;
}
function paletteFor(c){
var h=Math.round(c.h)%360;
var sat=c.s<8?Math.round(c.s):Math.max(35,Math.min(62,Math.round(c.s)));
var accentL=Math.max(32,Math.min(40,Math.round(c.l)||38));
if(c.l>92)accentL=45;
if(c.l<8)accentL=26;
function col(li,s2){return "hsl("+h+","+(s2==null?sat:s2)+"%,"+li+"%)"}
function rgb(li,s2){return hslRgb(h,s2==null?sat:s2,li)}
var softSat=Math.min(sat,55),cardSat=Math.min(sat,45);
var pal={
h:h,sat:sat,hex:c.hex,
bg:col(88,softSat),card:col(94,cardSat),card2:col(96,cardSat),
soft:col(84,softSat),mid:col(72,softSat),nav:col(84,softSat),
accent:col(accentL),strong:col(Math.max(20,accentL-8)),dark:col(28),
muted:col(38,Math.min(sat,60)),text:col(17,Math.min(sat,65)),
border:col(72,softSat),tint:hslHex(h,softSat,90),
gradient:"linear-gradient(to right, "+col(Math.max(20,accentL-8))+" 0%, "+col(accentL)+" 55%, "+col(Math.max(24,accentL-4))+" 100%)",
softGradient:"linear-gradient(to right, "+col(82,softSat)+" 0%, "+col(88,softSat)+" 55%, "+col(84,softSat)+" 100%)",
midGradient:"linear-gradient(to right, "+col(62,softSat)+" 0%, "+col(70,softSat)+" 55%, "+col(66,softSat)+" 100%)",
rgb:{bg:rgb(88,softSat),card:rgb(94,cardSat),card2:rgb(96,cardSat),soft:rgb(84,softSat),mid:rgb(72,softSat),nav:rgb(84,softSat),accent:rgb(accentL),strong:rgb(Math.max(20,accentL-8)),dark:rgb(28),muted:rgb(38,Math.min(sat,60)),text:rgb(17,Math.min(sat,65)),border:rgb(72,softSat),white:[255,255,255],light:rgb(90,softSat)}
};
return pal;
}
function ensureStyle(){
var st=document.getElementById("al-hashemi-theme-style");
if(st)return st;
st=document.createElement("style");st.id="al-hashemi-theme-style";
st.textContent=
'html[data-app-theme],html[data-app-theme] body{background:var(--theme-bg)!important}'+
'html[data-app-theme] header,html[data-app-theme] header.sticky{background:var(--theme-gradient)!important}'+
'html[data-app-theme] nav{background:var(--theme-nav)!important}'+
'html[data-app-theme] #ms-listen,html[data-app-theme] #ms-reciter{background:var(--theme-bg)!important}'+
'html[data-app-theme] a{color:var(--theme-dark)}'+
'html[data-app-theme] input,html[data-app-theme] select,html[data-app-theme] textarea{accent-color:var(--theme-accent)}'+
'html[data-app-theme] ::placeholder{color:var(--theme-muted)!important;opacity:.85}'+
'html[data-app-theme] ::selection{background:var(--theme-soft);color:var(--theme-text)}'+
'html[data-app-theme] *{scrollbar-color:var(--theme-mid) var(--theme-bg)}';
(document.head||document.documentElement).appendChild(st);
return st;
}
var themeState=null,themedEls=new Set(),themedData=new WeakMap();
var themeObserver=null,pendingRoots=new Set(),pendingInvalidate=new Set(),themeRaf=0;
var THEME_PROPS=["background-color","background-image","color","border-top-color","border-right-color","border-bottom-color","border-left-color","outline-color","fill","stroke"];
function rgbParse(str){
if(!str)return null;
var m=/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)/.exec(str);
if(!m)return null;
return {r:+m[1],g:+m[2],b:+m[3],a:m[4]==null?1:+m[4]};
}
function lightOf(c){return (Math.max(c.r,c.g,c.b)+Math.min(c.r,c.g,c.b))/510}
function rgbaStr(rgb,a){return a>=0.999?"rgb("+rgb[0]+","+rgb[1]+","+rgb[2]+")":"rgba("+rgb[0]+","+rgb[1]+","+rgb[2]+","+a+")"}
function mapBg(c,pal){
if(!c||c.a<=0.03)return null;
var L=lightOf(c),key;
if(c.a<0.95)key=L>0.75?"card":(L>0.45?"accent":"dark");
else if(L>=0.97)key="card";
else if(L>=0.92)key="card";
else if(L>=0.82)key="bg";
else if(L>=0.75)key="soft";
else if(L>=0.68)key="mid";
else if(L>=0.52)key="strong";
else if(L>=0.35)key="strong";
else key="dark";
return rgbaStr(pal.rgb[key],c.a);
}
function mapText(c,pal){
if(!c||c.a<=0.03)return null;
var L=lightOf(c),key;
if(L>=0.92)key="white";
else if(L>=0.75)key="light";
else if(L>=0.55)key="strong";
else if(L>=0.38)key="muted";
else if(L>=0.20)key="dark";
else key="text";
return rgbaStr(pal.rgb[key],c.a);
}
function mapBorder(c,pal){
if(!c||c.a<=0.03)return null;
var L=lightOf(c),key=L>=0.85?"border":(L>=0.65?"mid":(L>=0.40?"accent":"dark"));
return rgbaStr(pal.rgb[key],c.a);
}
function mapFill(c,pal){
if(!c||c.a<=0.03)return null;
var L=lightOf(c),key;
if(L>=0.92)key="white";
else if(L>=0.80)key="soft";
else if(L>=0.62)key="mid";
else if(L>=0.40)key="strong";
else key="dark";
return rgbaStr(pal.rgb[key],c.a);
}
function themeExcluded(el){
if(!el||el.nodeType!==1)return true;
var tag=el.tagName;
if(tag==="IMG"||tag==="VIDEO"||tag==="CANVAS"||tag==="IFRAME"||tag==="SCRIPT"||tag==="STYLE"||tag==="LINK"||tag==="META"||tag==="HEAD")return true;
if(tag==="INPUT"&&(el.getAttribute("type")||"")==="color")return true;
if(el.closest&&el.closest("[data-pick-color-hsl],[data-rec-c],[data-palette]"))return true;
if(tag==="BUTTON"){
var al=el.getAttribute("aria-label")||"";
if(/^hsl\(/.test(al)||/^#[0-9a-f]{6}$/i.test(al))return true;
}
return false;
}
function origFor(el){
var o={};
THEME_PROPS.forEach(function(p){o[p]=[el.style.getPropertyValue(p),el.style.getPropertyPriority(p)]});
return o;
}
function baseFor(el){
var cs=getComputedStyle(el),isSvg=typeof SVGElement!=="undefined"&&el instanceof SVGElement;
function side(name){
var w=parseFloat(cs["border"+name+"Width"])||0,st=cs["border"+name+"Style"];
if(!w||st==="none"||st==="hidden")return null;
return rgbParse(cs["border"+name+"Color"]);
}
var ow=parseFloat(cs.outlineWidth)||0;
return {
bg:rgbParse(cs.backgroundColor),color:rgbParse(cs.color),
bgImage:cs.backgroundImage,
borders:[side("Top"),side("Right"),side("Bottom"),side("Left")],
outline:(ow&&cs.outlineStyle!=="none")?rgbParse(cs.outlineColor):null,
fill:isSvg&&cs.fill!=="none"?rgbParse(cs.fill):null,
stroke:isSvg&&cs.stroke!=="none"?rgbParse(cs.stroke):null
};
}
function setThemeProp(el,prop,val){
if(val)el.style.setProperty(prop,val,"important");
}
function applyToEl(el){
if(!themeState||themeExcluded(el))return;
var d=themedData.get(el);
if(!d){d={base:baseFor(el),orig:origFor(el),appliedBg:null};themedData.set(el,d);themedEls.add(el)}
var b=d.base,pal=themeState.pal;
d.appliedBg=mapBg(b.bg,pal);
if(el===document.body||(el.classList&&el.classList.contains("hatch-space-root")))d.appliedBg=rgbaStr(pal.rgb.bg,1);
if(el.tagName==="NAV")d.appliedBg=rgbaStr(pal.rgb.nav,1);
setThemeProp(el,"background-color",d.appliedBg);
if(b.bgImage&&b.bgImage!=="none"&&b.bgImage.indexOf("url(")<0&&b.bgImage.indexOf("gradient")>=0&&!/rgba\([^)]*,\s*0\)/.test(b.bgImage)){
var stops=b.bgImage.match(/rgba?\([^)]+\)/g)||[],sum=0,n=0;
stops.forEach(function(x){var c=rgbParse(x);if(c&&c.a>0.03){sum+=lightOf(c);n++}});
var avg=n?sum/n:0.5;
setThemeProp(el,"background-image",avg>=0.75?pal.softGradient:(avg>=0.52?pal.midGradient:pal.gradient));
}
setThemeProp(el,"color",mapText(b.color,pal));
var sides=["border-top-color","border-right-color","border-bottom-color","border-left-color"];
b.borders.forEach(function(c,i){setThemeProp(el,sides[i],mapBorder(c,pal))});
setThemeProp(el,"outline-color",mapBorder(b.outline,pal));
setThemeProp(el,"fill",mapFill(b.fill,pal));
setThemeProp(el,"stroke",mapFill(b.stroke,pal));
}
function restoreEl(el){
var d=themedData.get(el);
if(!d)return;
THEME_PROPS.forEach(function(p){
var o=d.orig[p];
if(o&&o[0])el.style.setProperty(p,o[0],o[1]||"");
else el.style.removeProperty(p);
});
themedData.delete(el);themedEls.delete(el);
}
function themeObserve(){
if(!themeState||!document.body)return;
if(!themeObserver){
themeObserver=new MutationObserver(function(muts){
muts.forEach(function(m){
if(m.type==="childList"){
m.addedNodes.forEach(function(node){if(node.nodeType===1)pendingRoots.add(node)});
}else if(m.type==="attributes"&&m.target.nodeType===1){
if(m.attributeName==="class")pendingInvalidate.add(m.target);
else if(m.attributeName==="style"){
var d=themedData.get(m.target);
if(!d){pendingRoots.add(m.target);return}
var cur=m.target.style.getPropertyValue("background-color");
if((d.appliedBg||"")!==cur)pendingInvalidate.add(m.target);
}
}
});
if(pendingRoots.size||pendingInvalidate.size)scheduleThemeScan();
});
}
themeObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","style"]});
}
function scheduleThemeScan(){
if(themeRaf)return;
themeRaf=requestAnimationFrame(function(){
themeRaf=0;
if(!themeState){pendingRoots.clear();pendingInvalidate.clear();return}
pendingInvalidate.forEach(function(el){if(el.isConnected){restoreEl(el);pendingRoots.add(el)}});
pendingInvalidate.clear();
var roots=Array.from(pendingRoots);pendingRoots.clear();
roots.forEach(function(root){if(root.isConnected)applyThemeTree(root)});
});
}
function applyThemeTree(root){
if(!themeState)return;
if(themeObserver)themeObserver.disconnect();
try{
var els;
if(root===document){
els=[document.documentElement];
if(document.body){els.push(document.body);els=els.concat(Array.from(document.body.querySelectorAll("*")))}
}else{
els=[root].concat(Array.from(root.querySelectorAll("*")));
}
els.forEach(applyToEl);
}finally{themeObserve()}
}
function applyColor(v){
var root=document.documentElement;
if(!v){
themeState=null;
if(themeObserver)themeObserver.disconnect();
Array.from(themedEls).forEach(restoreEl);
root.removeAttribute("data-app-theme");
["--theme-bg","--theme-card","--theme-card2","--theme-soft","--theme-mid","--theme-nav","--theme-accent","--theme-strong","--theme-dark","--theme-muted","--theme-text","--theme-border","--theme-gradient","--bg","--border","--accent","--rec-accent"].forEach(function(k){root.style.removeProperty(k)});
var meta0=document.querySelector('meta[name="theme-color"]');
if(meta0)meta0.setAttribute("content","#2196d6");
return;
}
var c=parseAnyColor(v);if(!c)return;
ensureStyle();
var pal=paletteFor(c);
themeState={color:c.hex,pal:pal};
root.setAttribute("data-app-theme",c.hex);
root.style.setProperty("--theme-bg",pal.bg);
root.style.setProperty("--theme-card",pal.card);
root.style.setProperty("--theme-card2",pal.card2);
root.style.setProperty("--theme-soft",pal.soft);
root.style.setProperty("--theme-mid",pal.mid);
root.style.setProperty("--theme-nav",pal.nav);
root.style.setProperty("--theme-accent",pal.accent);
root.style.setProperty("--theme-strong",pal.strong);
root.style.setProperty("--theme-dark",pal.dark);
root.style.setProperty("--theme-muted",pal.muted);
root.style.setProperty("--theme-text",pal.text);
root.style.setProperty("--theme-border",pal.border);
root.style.setProperty("--theme-gradient",pal.gradient);
root.style.setProperty("--bg",pal.bg);
root.style.setProperty("--border",pal.border);
root.style.setProperty("--accent",pal.accent);
root.style.setProperty("--rec-accent",pal.accent);
var meta=document.querySelector('meta[name="theme-color"]');
if(meta)meta.setAttribute("content",hslHex(pal.h,pal.sat,Math.max(20,Math.min(48,Math.round(c.l)||42)-8)));
applyThemeTree(document);
}
function choose(v,paletteName){
var c=v?parseAnyColor(v):null;
var s=settings();
if(c)s.themeColor=c.hex;else delete s.themeColor;
s.palette=paletteName||(c?"custom":"classic");
saveSettings(s);
try{
if(c)localStorage.setItem("ms-rec-color",c.hex);else localStorage.removeItem("ms-rec-color");
localStorage.setItem("mktbty-mushaf-color-v58",JSON.stringify(c?paletteFor(c).tint:"#fbeef6"));
}catch(_){}
applyColor(c?c.hex:null);
}
window.__chooseAppColor=choose;
window.__themeTintFor=function(v){
var c=parseAnyColor(v);if(!c)return v;
return c.l>=78?c.hex:paletteFor(c).tint;
};
window.__applyAppColor=applyColor;
var savedTheme=settings().themeColor;
if(savedTheme)applyColor(savedTheme);
})();
