// Caption and time range of each edited Darija take in shops.mp3.
export const orders = [
  [0,1.4502,"عطيني نص كيلو ديال أتاي.","Half a kilo of tea, please.","Un demi-kilo de thé, s’il vous plaît."],
  [1.4502,2.7594,"الورقة الخضرا ولا الحمرا؟","Green packet or red?","Le paquet vert ou le rouge ?"],
  [4.2096,1.1602,"واش كاين الخبز سخون؟","Got any warm bread?","Il y a du pain chaud ?"],
  [5.3699,2.6196,"غير دابا خرج من الفران.","Just out of the oven.","Il sort du four."],
  [7.9894,1.352,"بغيت نشوف هاد القفطان.","Could I see that caftan?","Je peux voir ce caftan ?"],
  [9.3414,1.7835,"تفضلي، شوفي هادا.","Here, have a look.","Tenez, regardez celui-ci."],
  [11.125,1.118,"عندك شي حاجة بالزرق؟","Anything in blue?","Vous avez du bleu ?"],
  [12.243,2.5388,"آه، كاين فالزرق حتى هو.","Yes, it comes in blue too.","Oui, ça existe en bleu aussi."],
  [14.7818,2.0943,"واحد نص نص، عافاك.","One noss noss, please.","Un noss noss, s’il te plaît."],
  [16.8761,1.2462,"بالسنيدة ولا بلا؟","With sugar or without?","Avec ou sans sucre ?"],
  [18.1224,1.616,"بلا سنيدة، الله يحفظك.","Without, thanks.","Sans sucre, merci."],
  [19.7383,2.5556,"ها القهوة ديالك، بالصحة.","Here’s your coffee. Enjoy!","Voilà ton café. Bessaha !"],
  [22.2939,1.1825,"واش وصلات الجورنالات؟","Are the papers in?","Les journaux sont arrivés ?"],
  [23.4764,2.5105,"آه، ها هوما هنا.","Yes, right here.","Oui, les voilà."],
  [25.9869,1.3785,"عندك شارژور ديال التيليفون؟","Got a phone charger?","Vous avez un chargeur ?"],
  [27.3654,1.5817,"ورّيني آش من تيليفون عندك.","Show me your phone.","Montre-moi ton téléphone."],
  [28.9471,1.2905,"عافاك، عندكم الما بارد؟","Do you have cold water?","Vous avez de l’eau fraîche ?"],
  [30.2376,1.1502,"آه، خدي من التلاجة.","Yes, help yourself from the fridge.","Oui, servez-vous dans le frigo."],
  [31.3878,1.2618,"شحال كيدير هاد الدفتر؟","How much for this notebook?","Ce cahier coûte combien ?"],
  [32.6496,1.1395,"هادا بسبعة دراهم.","Seven dirhams.","Sept dirhams."],
  [33.7892,1.5016,"بغيت جوج مسمنات.","Two msemen, please.","Deux msemen, s’il vous plaît."],
  [35.2908,1.1759,"بالعسل ولا بالجبن؟","With honey or cheese?","Au miel ou au fromage ?"],
  [36.4666,1.4432,"واش باقي شي طابلة خاوية؟","Is there a free table?","Il reste une table ?"],
  [37.9099,1.6266,"كاينة وحدة تما حدا الشرجم.","One over by the window.","Il en reste une près de la fenêtre."]
];

export function orderFor(pair) {
  const [buyer, seller]=pair, shop=pair.store;
  switch (shop.type) {
    case 0: return seller.f ? [0,1] : [16,17];
    case 1: return (buyer.visit+shop.seed)%2 ? [2,3] : [20,21];
    case 2: return [4,5,6,7];
    case 3: return [14,15];
    case 4: return buyer.f ? [18,19] : [12,13];
    case 5: return buyer.f ? [22,23] : [8,9,10,11];
  }
}
