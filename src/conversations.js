import { localTalk, relevance } from './local-talk.js';
import { orders, orderFor } from './orders.js';

// Neighbours talking to each other. Start and duration in neighbours.mp3.
// Each exchange alternates two people, beginning with the first cast member.
export const takes = [
  [0,1.1187,'آش طيبتي اليوم؟','What did you cook today?','Tu as préparé quoi aujourd’hui ?'],
  [1.1187,2.9339,'درت طاجين بالزيتون، أجي تغدّاي!','Olive tagine. Come over for lunch!','Un tajine aux olives. Viens déjeuner !'],
  [4.0526,1.9598,'واخا، نجي عندك من بعد.','OK, I’ll come by later.','D’accord, je passe tout à l’heure.'],
  [6.0125,1.4173,'آش من ساعة الماتش اليوم؟','What time’s the match today?','Le match est à quelle heure ?'],
  [7.4297,1.4714,'مع الثمنية، ما تعطلش!','Eight. Don’t be late!','À huit heures, sois à l’heure !'],
  [8.9012,1.342,'صافي، نتلاقاو هنا.','All right, see you here.','Ça marche, on se retrouve ici.'],
  [10.2431,1.093,'واش داز الطرام؟','Has the tram gone?','Le tram est passé ?'],
  [11.3362,1.9891,'دابا عاد داز، تسنّى معايا.','Just missed it. Wait with me.','Il vient de passer. Attends avec moi.'],
  [13.3253,1.5517,'آشنو نشربو؟','What shall we drink?','On boit quoi ?'],
  [14.877,1.0942,'أتاي بالنعناع.','Mint tea.','Un thé à la menthe.'],
  [15.9712,.977,'حتى أنا بحالك.','Same for me.','Pareil pour moi.'],
  [16.9482,1.1793,'بشحال هاد الليمون؟','How much are the oranges?','Elles sont à combien, les oranges ?'],
  [18.1275,1.8383,'غير خمسة دراهم للكيلو.','Just five dirhams a kilo.','Cinq dirhams le kilo seulement.'],
  [19.9658,1.5937,'عطيني جوج كيلو عافاك.','Two kilos, please.','Deux kilos, s’il te plaît.'],
  [21.5595,1.3247,'واش باقي عندك الحوت؟','Any fish left?','Il te reste du poisson ?'],
  [22.8842,2.1606,'آه، عاد جابوه من المرسى.','Yes, just in from the port.','Oui, ça vient d’arriver du port.'],
  [25.0448,1.2376,'فين لقيتي هاد السردين؟','Where did you find those sardines?','Où tu as trouvé ces sardines ?'],
  [26.2824,1.6863,'واش باقا شي بلاصة هنا؟','Is there a seat here?','Il reste une place ici ?'],
  [27.9686,2.8729,'إيه، تفضلي، مرحبا.','Yes, go ahead. Welcome.','Oui, vas-y, bienvenue.'],
  [30.8415,2.8915,'شوف البحر، شحال زوين اليوم!','Look how beautiful the sea is today!','Regarde comme la mer est belle aujourd’hui !'],
  [33.7331,1.9142,'يلا نمشيو حتى للفنار.','Let’s walk to the lighthouse.','On va jusqu’au phare ?'],
  [35.6472,1.3284,'فاش غادي يبدا الفيلم؟','When does the film start?','Le film commence quand ?'],
  [36.9757,2.3685,'باقي ربع ساعة، ما تزربيش.','In fifteen minutes. No rush.','Dans un quart d’heure, on a le temps.']
];

export const stall = [
  [0,2.28,'آ لالّا، السردين طري!','Fresh sardines, madam!','Des sardines fraîches, madame !'],
  [2.28,1.28,'دير ليا كيلو.','I’ll take a kilo.','Mettez-moi un kilo.']
];

// The last value is the pause to the next line, measured from the end of
// the edited clip. Some friends start their reply during the preceding breath.
export const friends = [
  [0,2.25,'شوفي، ماشي هداك ياسين؟','Look, isn’t that Yassine?','Regarde, c’est pas Yassine ?',-.32],
  [2.25,2.85,'لا آ ختي، ياسين راه فمراكش!','No, Yassine’s in Marrakesh!','Mais non, Yassine est à Marrakech !',-.29],
  [5.1,1.86,'آه، غير شبّهت ليه!','Oh, he just looks like him!','Ah, c’est son sosie !'],
  [6.96,2.48,'عافاك، فين كاينة المحطّة ديال الطرام؟','Excuse me, where’s the tram stop?','Pardon, où est l’arrêt du tram ?',.04],
  [9.44,2.52,'سير نيشان، راه هي هاديك تما.','Straight ahead, just over there.','Tout droit, juste là-bas.'],
  [11.96,2.38,'آ صاحبي، فاتك واحد الݣول!','You missed quite a goal!','T’as raté un de ces buts !',-.24],
  [14.34,.97,'شكون ماركا؟','Who scored?','Qui a marqué ?']
];

const scripts = [
  ['yassine','ff',[0,1,2],'friends'],
  ['directions','mm',[3,4],'friends'],
  ['goal','mm',[5,6],'friends'],
  ['sardines','mf',[0,1]],
  ['cinema', 'fm', [21,22]], ['sea', 'ff', [19,20]], ['seat', 'ff', [17,18]],
  ['market', 'fm', [14,15]], ['market', 'mm', [11,12,13]], ['market', 'mm', [16,15]],
  ['tram', 'mf', [6,7]], ['cafe', 'mm', [8,9,10]],
  ['lunch', 'ff', [0,1,2]], ['match', 'mm', [3,4,5]]
];

export class Conversations {
  next = 0;
  constructor(parent=null) {
    this.behind=!!parent;
    this.recent=parent?.recent || new Map();
    if(!parent) this.other=new Conversations(this);
  }

  update(play) {
    this.advance(play);
    this.other.advance(play);
  }

  discard() {
    this.scene?.request?.abort();
    this.scene?.release?.();
    this.scene=null;
  }

  reset() {
    this.discard();
    this.other?.discard();
    this.next=0;
    if(this.other)this.other.next=0;
  }

  advance(play) {
    const { audio, G, set } = play.h, { bike, life, sky } = G;
    const sound = audio.street;
    if (!audio.on || !sound?.buffers.neighbours) { this.discard(); return; }
    const now = sound.c.currentTime;
    if(this.scene?.request && !this.scene.clip && (now>this.scene.deadline ||
        this.scene.people.some(q=>!q.here || Math.hypot(q.X-bike.x,q.Z-bike.z)>23))) {
      this.scene.pair.until=now+.25;
      this.discard();
      return;
    }
    // Leave the foreground caption and direct greetings to the nearest
    // exchange. A second pair can finish a quieter story on its own clock.
    if(this.behind && !this.scene && life.pairs.length<2) return;
    // A reply may overlap its partner. A bell greeting still has priority.
    const exchange=this.scene?.previous && this.scene.previous===sound.voice?.person;
    if (now<this.next || (!this.behind && !exchange && now<sound.nextVoice)) return;
    if (!this.scene) {
      this.next = now + .4;
      if (!this.behind && play.chat > 0) return;
      const market = Math.hypot(bike.x - 743, bike.z) < 85 && sky.hour > 6 && sky.hour < 20;
      const tram = life.heard?.tram.d < 75;
      const cinema = Math.hypot(bike.x - 509, bike.z - 69) < 52;
      const sea = play.h.coast?.() < 105;
      const context={market,tram,sea,hour:sky.hour,delivery:life.mopeds?.some(m=>
        m.delivery && !m.off && Math.hypot(m.X-bike.x,m.Z-bike.z)<25)};
      let best = Infinity;
      for (const pair of life.pairs) {
        // Don't consume an arrival scene during the initial greeting cooldown.
        if(this.behind && (pair[0].stall || pair[0].cinema)) continue;
        if (this.behind ? pair.distance<6 || pair.distance>20 : pair.distance>14) continue;
        if (pair.until > now || pair.some(q => !q.here || q.wave || q.hop)) continue;
        if (pair.store) {
          if (!sound.buffers.shops) continue;
          const lines = orderFor(pair), topic = 'order'+lines[0], score = pair.distance-10;
          if (score<best && !(this.recent.get(topic)>now)) {
            best = score;
            this.scene = {pair,people:pair,lines,topic,turn:0,order:true};
          }
          continue;
        }
        if(sound.exchange && !pair[0].cinema && !pair[0].stall) {
          const cast=pair[0].f===pair[1].f ? pair[0].f?'ff':'mm' : 'fm';
          for(const [topic,roles,cues] of localTalk) {
            if(cast!==roles || this.recent.get(topic)>now || topic===pair.last) continue;
            const bonus=relevance(topic,pair[0],context);
            if(bonus==null) continue;
            const score=pair.distance-6.5-bonus-Math.random()*3.1;
            if(score>=best)continue;
            best=score;
            const people=cast==='fm' && !pair[0].f?[pair[1],pair[0]]:pair;
            this.scene={pair,people,topic,cues,lines:[0,1],turn:0,bank:'local'};
          }
        }
        for (const [topic, cast, lines,bank] of scripts) {
          if(bank && !sound.buffers[bank]) continue;
          if(topic==='yassine' && (pair[0].sits || pair[0].terrace || pair[0].cinema)) continue;
          if(topic==='directions' && (pair[0].sits || !tram)) continue;
          if(topic==='goal' && (!pair[0].sits || sky.hour<17)) continue;
          if (this.recent.get(topic) > now) continue;
          if(topic==='sardines' && (!market || !sound.buffers.stall || !pair[0].stall)) continue;
          if (topic === 'cinema' && (!cinema || !pair[0].cinema) || topic === 'sea' && !sea || topic === 'seat' && !pair[0].sits && !pair[0].terrace ||
              topic === 'market' && !market || topic === 'tram' && (!tram || pair[0].sits) ||
              topic === 'lunch' && (sky.hour < 10 || sky.hour > 15) ||
              topic === 'cafe' && !pair[0].sits || topic === 'match' && sky.hour > 20) continue;
          const people = pair[0].f === (cast[0] === 'f') ? pair : [pair[1], pair[0]];
          if (people.some((q,i) => q.f !== (cast[i] === 'f'))) continue;
          const score = pair.distance+(topic===pair.last?5:0) - (bank ? 8 : topic==='sardines' || topic==='cinema' ? 21 : topic === 'market' ? 13 :
            topic === 'match' || topic === 'lunch' ? 0 : 7);
          if (score >= best) continue;
          best = score;
          this.scene = { pair, people, lines, topic, bank, turn: 0 };
        }
      }
      if (!this.scene) return;
      const chosen=this.scene;
      if(chosen.cues) {
        // Decode just the selected two lines. No promise starts sound on
        // its own. Re-check positions, interruptions and range on the next tick.
        chosen.deadline=now+2.5;
        chosen.request=new AbortController();
        sound.exchange(chosen.topic,chosen.request.signal).then(buffer=>{
          if(this.scene!==chosen)return;
          chosen.clip=buffer;
          if(buffer)chosen.release=sound.retain?.(buffer);
        });
      }
      this.scene.pair.until=now+90;
      // Break ties on the next visit to avoid repeating the same snippet.
      this.scene.pair.last=this.scene.topic;
      this.recent.set(this.scene.topic, now + 55);
      if(this.behind){
        this.next=now+.34+Math.random()*.52;
        return;
      }
    }

    const { people, turn, lines, order, bank } = this.scene;
    const person = people[turn % 2];
    const x = person.X - bike.x, z = person.Z - bike.z, d = Math.hypot(x,z);
    if (people.some(q=>!q.here) || d > 23 || (!this.behind && play.chat > 0) || (order && !people[0].served)) { this.discard(); return; }
    if(this.scene.cues && !this.scene.clip) {
      if(now>this.scene.deadline || this.scene.clip===null) {
        this.scene.pair.until=now+.25;
        this.discard();
      }
      return;
    }
    const fish=this.scene.topic==='sardines';
    const [start, duration, ar, en, fr, pause] = (this.scene.cues || (order ? orders : fish ? stall : bank ? friends : takes))[lines[turn]];
    const yaw = life.listenerYaw ?? bike.yaw;
    this.scene.previous=person;
    sound.utter(order ? 'shops' : fish ? 'stall' : bank || 'neighbours', start, duration, person, (x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(3,d), d/24, this.behind, this.scene.clip);
    person.talking = duration;
    const partner=people[1-turn%2];
    person.partner=partner;
    partner.partner=person;
    partner.listener=duration+.26;
    partner.listenFor=partner.listener;
    if(!this.behind) play.bubble(person, ar, set.lang === 'ar' ? '' : set.lang === 'fr' ? fr : en, duration + .45);
    this.next=now+duration+(pause!=null ? pause+Math.random()*.06 :
      this.scene.cues ? (['late','keys','deny','basket','kickoff'].includes(this.scene.topic) ? -.17 : -.04+Math.random()*.18) :
      fish ? .045 : order ? .06+Math.random()*.19 : .12+Math.random()*.22);
    if (++this.scene.turn === lines.length) {
      if(!this.behind) play.chat = duration + 3;
      this.discard();
      this.next += 5 + Math.random() * 5;
    }
  }
}
