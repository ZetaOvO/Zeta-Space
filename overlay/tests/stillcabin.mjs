export async function run({api,hud,shot,tap,down,up,wait,until,native,config}){
 const take=label=>shot(config.tag+'-'+label);
 tap(13);await until(()=>hud.screen()==='home','title');await wait(1050);tap(13);await until(()=>hud.screen()==='arrival','arrival');down(32);
 await until(()=>api.state==='hangar'&&!hud.live.arrival,'hangar',125000);up(32);await wait(1100);
 const {departure:d,shipView:v}=api._internals;
 down(160);down(87);await until(()=>d.nearRamp(),'ramp');if(v.rampTarget<.5)tap(70);
 await until(()=>api.state==='shipwalk','cabin');up(160);await until(()=>v.walkPos.z<2.9,'corridor');up(87);await wait(1500);
 tap(118);await wait(1100);
 for(const [label,z] of [['cabin',2.65],['hall',0],['bridge',-4.7]]){
 v.walkPos.z=z;v.walkPos.x=0;await wait(2100);console.log(label,v.walkPos,native.screen(4).evaluations);await take(label);
 }
}
