// The same trade and opening times drive the façade, lights, wares and cast.
// Rows 0–5 are neighbourhood shop names. The last two rows are mapped venues.
export const trades = [
  {kind:'grocer', picture:0, hours:[7,23], names:[
    ['Moulat Lhanout','مولات الحانوت'], ['Al Amal','مواد غذائية الأمل'],
    ['Chez Driss','عند ادريس'], ['Laiterie Al Wifaq','محلبة الوفاق']]},
  {kind:'bread', picture:1, hours:[5.5,20.5], names:[
    ['Four du quartier','فران الحومة'], ['Msemen & Harcha','مسمن وحرشة'],
    ['Pâtisserie Nada','حلويات ندى'], ['Boulangerie Al Fajr','مخبزة الفجر']]},
  {kind:'cloth', picture:3, hours:[10,20], names:[
    ['Caftans Zineb','قفاطين زينب'], ['Broderie Al Bahia','طرز الباهية'],
    ['Dar Lkhiyat','دار الخياط'], ['Le Fil Doré','الخيط الذهبي']]},
  {kind:'phone', picture:5, hours:[10,21], names:[
    ['Réparation Jawal','إصلاح الهواتف'], ['Point Mobile','لوازم الهاتف'],
    ['Casa Télécom','كازا تيليكوم'], ['Allô Dar','ألو دار']]},
  {kind:'press', picture:7, hours:[6.5,20], names:[
    ['Kiosque du matin','كشك الصباح'], ['Librairie du coin','مكتبة الحي'],
    ['Presse & Revues','صحف ومجلات'], ['Papeterie Al Qalam','وراقة القلم']]},
  {kind:'coffee', picture:4, hours:[6,23.75], names:[
    ['Café Bab El Marsa','قهوة باب المرسى'], ['Café Les Arcades','مقهى الأقواس'],
    ['Café L’Horloge','قهوة الساعة'], ['Café des Habitués','مقهى العشرة']]}
];

// Coordinates in metres from the Overture place list in data/places.json.
// Use the name once, only on an eligible nearby public-facing wall.
const venues = [
  ['Café de France','مقهى فرنسا',227,-75],['Café Ramses','مقهى رمسيس',202,-37],
  ['Café Isis','مقهى إيزيس',237,-16],['Café Kevine','مقهى كيفين',508,-64],
  ['Café des Fleurs','مقهى الزهور',674,30],['Café Eden Ice','مقهى إيدن آيس',284,25],
  ['Café La Croissanterie','مقهى لا كرواسونتري',642,-152],['L’Entract Café','مقهى لونتراكت',673,-125]
];
const palette = [
  ['#236348','#efe2ad'],['#984524','#ffe4b9'],['#632743','#f5d399'],
  ['#264e78','#dbf3f4'],['#135557','#fcf1d2'],['#793626','#f4e3ba']
];
export const names = [...trades.flatMap(t=>t.names), ...venues].map(([fr,ar],i)=>{
  const [ink,paper] = palette[Math.min(5,i>>2)];
  return [fr,ar,...(i%4===2 ? [paper,ink] : [ink,paper])];
});
export const isTrading = (trade,h) => h>=trade.hours[0] && h<trade.hours[1];
export const atShop = (shop,side,out) => [
  shop.x+shop.dx*side+shop.dz*out, shop.z+shop.dz*side-shop.dx*out
];

export class ShoppingStreets {
  stores = [];
  points = new Map();
  storesNear(x,z) {
    const key=Math.floor(x/22)*4096+Math.floor(z/22);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
      const q=this.points.get(key+4096*i+j);
      if(q && (q.x-x)**2+(q.z-z)**2<14**2) return true;
    }
    return false;
  }
  occupied = new Set();
  named = new Set();
  // Select a single bay on a frontage, using a local grid to keep clear of
  // neighbours. No changes to the city's seeded stream or to passable streets.
  add(city,b,x1,z1,x2,z2,len,n) {
    if (b.style>2 || !n || len<5 || x1< -240 || x1>925 || z1< -1200 || z1>235) return;
    const dx=(x2-x1)/len, dz=(z2-z1)/len, bay=Math.floor(n/2), width=len/n;
    const x=x1+dx*(bay+.5)*width, z=z1+dz*(bay+.5)*width;
    if (z< -300 && x>380 || z< -620 && x>230) return;
    const cell=Math.floor(x/22)*4096+Math.floor(z/22);
    if (city.roof(x+dz*1.6,z-dx*1.6)) return;
    const street=city.nearestStreet(x,z,e=>e.kind<=6,30);
    if (!street || street.d>16 || ((street.x-x)*dz-(street.z-z)*dx)<street.d*.68) return;
    const seed=Math.abs(Math.floor(31*x+73*z+b.seed*657));
    const named=venues.findIndex(([, , X,Z],i)=> !this.named.has(i) && Math.hypot(X-x,Z-z)<17);
    if (named<0 && (this.occupied.has(cell) || seed%5===0)) return;
    if (named<0 && this.storesNear(x,z)) return;
    // Cloth, groceries and bread in the medina. More kiosks and cafés along the tram.
    const mix=z< -195 ? [0,1,2,2,0,1,5,3,4] : [1,5,3,4,0,5,2,4,0];
    const type=named>=0 ? 5 : mix[seed%mix.length];
    const index=named>=0 ? 24+named : type*4+(Math.floor(seed/11)%4);
    if (named>=0) this.named.add(named);
    this.occupied.add(cell);
    const shop={x,z,dx,dz,bay,width,type,index,seed,yaw:Math.atan2(dz,dx),name:names[index][0]};
    const [u,v]=atShop(shop,0,.62);
    const [a,bz]=atShop(shop,-.9,.61), [e,f]=atShop(shop,.9,.61);
    shop.display=city.clearance(u,v,.52)>.46 && city.clearance(a,bz,.46)>.4 &&
      city.clearance(e,f,.46)>.4 && city.open(a,bz,e,f,.45,.9);
    if (shop.display) city.addSolid(a,bz,e,f,.36);
    this.stores.push(shop);
    this.points.set(cell,shop);
    return shop;
  }
}

// A street-level arrival for a shared ride, without adding a mission or a marker.
// Face an open stretch of pavement from the edge of the road.
export function shopView(city,id) {
  const target=id==='bakery' ? [512,181,1] : id==='shops' ? [515,31,5] : null;
  if (!target) return;
  const [X,Z,type]=target;
  const shop = city.shops.find(s=>s.staff && s.type===type && Math.hypot(s.x-X,s.z-Z)<2);
  if (!shop) return;
  const [x,z]=atShop(shop,-3,7.6);
  if (city.roof(x,z) || city.clearance(x,z,2)<1.5 || city.railed(x,z,1.3)) return;
  return {staff:shop.staff,arrival:{x,z,yaw:Math.atan2(shop.x-x,z-shop.z)},elevation:.22,
    en:shop.name,fr:shop.name,ar:names[shop.index][1]};
}
