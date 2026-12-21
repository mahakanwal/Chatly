const journey = $('#journey');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width:760px)');
let travel = 0, pin = 0, previous = 0, frame = 0, manual = false;
let transition;
function focusTour(){
  manual = true;
  const destination = narrow.matches ? $('.pitch').getBoundingClientRect().bottom - pin :
    journey.getBoundingClientRect().top - pin;
  window.scrollBy({top:destination, behavior:reduced.matches?'instant':'smooth'});
}
function measureTour(){
  const sticky = narrow.matches ? show : $('#tour');
  const height = sticky.offsetHeight;
  pin = Math.max(0, (innerHeight - height) / 2);
  travel = reduced.matches || height > innerHeight + 12 ? 0 : Math.round(innerHeight * 1.65);
  journey.style.setProperty('--travel', travel+'px');
  journey.style.setProperty('--pin', pin+'px');
  document.documentElement.classList.toggle('guided', !!travel);
  $('.note').textContent = travel ? 'Scroll to explore · Sample data' : 'Interactive preview · Sample data';
  updateTour();
}
function updateTour(){
  frame = 0;
  if(!travel || manual) return;
  const anchor = narrow.matches ? $('.pitch') : journey;
  const rect = anchor.getBoundingClientRect();
  const progress = Math.min(1, Math.max(0, (pin - (narrow.matches ? rect.bottom : rect.top))/travel));
  const position = progress * 3;
  const index = Math.round(position);
  const phase = Math.cos(position*Math.PI);
  const peak = Math.sin(position*Math.PI)**2;
  show.classList.toggle('moving',progress>0);
  device.style.setProperty('--turn',(-14*phase - 39*Math.sin(position*Math.PI))+'deg');
  device.style.setProperty('--pitch',(4*phase-9*peak)+'deg');
  device.style.setProperty('--roll',8*phase+'deg');
  device.style.setProperty('--size',1-.085*peak);
  show.style.setProperty('--spin',(-16*progress)+'deg');
  if(previous===index)return;
  const direction = index>previous?1:-1;
  previous=index;
  if(index===current)return;
  if(device.contains(document.activeElement))document.activeElement.blur();
  show.classList.remove('active');
  render(index);
  transition?.cancel();
  transition=display.animate([
    {opacity:.25,transform:'translateX('+direction*13+'%) scale(.94)'},
    {opacity:1,transform:'none'}
  ],{duration:320,easing:'cubic-bezier(.2,.75,.25,1)'});
}
function resumeTour(){
  if(!manual)return;
  manual=false;
  previous=0;
}
for(const event of ['wheel','touchstart','keydown','pointerdown']){
  addEventListener(event,resumeTour,{passive:true});
}
addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(updateTour)},{passive:true});
let lastWidth=innerWidth;
addEventListener('resize',()=>{
  if(lastWidth!==innerWidth || !narrow.matches){
    lastWidth=innerWidth;
    measureTour();
  }
});
reduced.addEventListener('change',measureTour);
measureTour();
document.fonts.ready.then(measureTour);
