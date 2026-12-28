// Chosen for the prototype: positions are approximate, and the list still needs Moroccool's review.
export type Sight = { id: string; city: string; name: string; lat: number; lng: number; minutes: number; best: string; tags: string[] };
const LIST = `
mar-koutoubia | marrakech | Koutoubia Mosque and gardens | 31.6238 | -7.9937 | 30 | any | outside, landmark, garden
mar-jemaa | marrakech | Jemaa el-Fna square | 31.6258 | -7.9891 | 60 | sunset | square, street life, free
mar-bahia | marrakech | Bahia Palace | 31.6217 | -7.9820 | 75 | morning | palace, architecture
mar-badi | marrakech | El Badi Palace | 31.6183 | -7.9858 | 60 | any | palace, ruins, history
mar-saadian | marrakech | Saadian Tombs | 31.6173 | -7.9890 | 40 | morning | history, architecture
mar-dar-si-said | marrakech | Dar Si Said, weaving and carpets | 31.6232 | -7.9839 | 60 | any | museum, craft, indoor
mar-bacha | marrakech | Dar El Bacha, Museum of Confluences | 31.6311 | -7.9925 | 75 | any | museum, palace, indoor
mar-secret | marrakech | Le Jardin Secret | 31.6311 | -7.9904 | 50 | any | garden, calm
mar-youssef | marrakech | Ben Youssef Madrasa | 31.6320 | -7.9862 | 50 | morning | architecture, history
mar-majorelle | marrakech | Majorelle Garden | 31.6414 | -8.0031 | 75 | morning | garden, art
mar-ysl | marrakech | Yves Saint Laurent Museum | 31.6416 | -8.0022 | 60 | any | museum, design, indoor
fes-jeloud | fes | Bab Bou Jeloud, the Blue Gate | 34.0616 | -4.9841 | 20 | any | gate, landmark, free
fes-bouinania | fes | Bou Inania Madrasa | 34.0622 | -4.9828 | 40 | morning | architecture, history
fes-attarine | fes | Al Attarine Madrasa | 34.0652 | -4.9736 | 40 | any | architecture, history
fes-qarawiyyin | fes | Al Quaraouiyine | 34.0649 | -4.9734 | 20 | any | outside, history, landmark
fes-nejjarine | fes | Nejjarine Museum of Wooden Arts | 34.0648 | -4.9759 | 60 | any | museum, craft, indoor
fes-chouara | fes | Chouara Tanneries | 34.0662 | -4.9709 | 40 | morning | craft, street life
fes-sbil | fes | Jnan Sbil Garden | 34.0593 | -4.9881 | 45 | any | garden, calm, family
fes-merinid | fes | Merinid Tombs viewpoint | 34.0698 | -4.9794 | 40 | sunset | view, history, free
cas-hassan | casablanca | Hassan II Mosque | 33.6085 | -7.6327 | 90 | morning | landmark, architecture, sea
cas-slaoui | casablanca | Abderrahman Slaoui Museum | 33.5924 | -7.6226 | 60 | any | museum, art, indoor
cas-ligue | casablanca | Arab League Park | 33.5882 | -7.6232 | 40 | any | garden, family, free
cas-mohammedv | casablanca | Mohammed V Square | 33.5913 | -7.6185 | 25 | any | square, architecture, free
cas-villa | casablanca | Villa des Arts | 33.5863 | -7.6292 | 50 | any | museum, art, indoor
cas-corniche | casablanca | The Corniche | 33.5972 | -7.6704 | 60 | sunset | sea, walk, free
rab-hassan | rabat | Hassan Tower | 34.0241 | -6.8228 | 40 | any | landmark, history
rab-mausoleum | rabat | Mausoleum of Mohammed V | 34.0226 | -6.8215 | 30 | any | landmark, architecture
rab-oudayas | rabat | Kasbah of the Udayas | 34.0315 | -6.8363 | 75 | sunset | old town, view, sea
rab-chellah | rabat | Chellah | 34.0067 | -6.8203 | 75 | morning | ruins, history, garden
rab-mmvi | rabat | Mohammed VI Museum of Modern Art | 34.0151 | -6.8328 | 75 | any | museum, art, indoor
rab-photo | rabat | National Museum of Photography | 34.0250 | -6.8507 | 50 | any | museum, art, indoor
tan-kasbah | tanger | Kasbah Museum | 35.7874 | -5.8144 | 60 | morning | museum, history, indoor
tan-socco | tanger | Grand Socco | 35.7843 | -5.8130 | 30 | any | square, street life, free
tan-legation | tanger | American Legation Museum | 35.7839 | -5.8107 | 50 | any | museum, history, indoor
tan-harris | tanger | Villa Harris Museum | 35.7828 | -5.7640 | 60 | any | museum, art, garden
tan-perdicaris | tanger | Perdicaris Park | 35.7914 | -5.8615 | 75 | any | nature, walk, family
tan-spartel | tanger | Cap Spartel | 35.7904 | -5.9236 | 50 | sunset | sea, view, landmark
tan-hercules | tanger | Caves of Hercules | 35.7598 | -5.9391 | 50 | any | nature, family, sea
aga-oufella | agadir | Agadir Oufella Kasbah | 30.4292 | -9.6241 | 60 | sunset | view, history
aga-beach | agadir | Agadir Beach | 30.4078 | -9.6022 | 120 | any | sea, family, free
aga-souk | agadir | Souk El Had | 30.4129 | -9.5796 | 75 | morning | market, craft, street life
aga-marina | agadir | Agadir Marina | 30.4231 | -9.6164 | 45 | any | sea, walk, free
aga-croco | agadir | Crocoparc | 30.3884 | -9.4837 | 120 | morning | family, nature
aga-amazigh | agadir | Amazigh Heritage Museum | 30.4162 | -9.5962 | 50 | any | museum, craft, indoor
mek-mansour | meknes | Bab Mansour | 33.8926 | -5.5646 | 20 | any | outside, gate, landmark
mek-hedim | meknes | Place El Hedim | 33.8933 | -5.5658 | 40 | sunset | square, street life, free
mek-jamai | meknes | Dar Jamai, National Museum of Music | 33.8937 | -5.5666 | 60 | any | museum, music, indoor
mek-ismail | meknes | Mausoleum of Moulay Ismail | 33.8908 | -5.5636 | 40 | morning | history, architecture
mek-souani | meknes | Heri es-Souani and Agdal basin | 33.8809 | -5.5573 | 60 | any | history, ruins, view
mek-volubilis | meknes | Volubilis Roman site | 34.0739 | -5.5555 | 120 | morning | ruins, history, nature
ess-skala | essaouira | Skala ramparts | 31.5150 | -9.7722 | 45 | sunset | sea, view, history
ess-port | essaouira | Fishing port | 31.5104 | -9.7714 | 45 | morning | sea, street life, free
ess-museum | essaouira | Sidi Mohammed Ben Abdellah Museum | 31.5139 | -9.7715 | 50 | any | museum, history, indoor
ess-dakira | essaouira | Bayt Dakira | 31.5134 | -9.7711 | 50 | any | museum, history, indoor
ess-beach | essaouira | Essaouira Beach | 31.5053 | -9.7639 | 90 | any | sea, family, free
`;
export const SIGHTS: Sight[] = LIST.trim().split("\n").map((l) => {
  const [id, city, name, lat, lng, minutes, best, tags] = l.split("|").map((x) => x.trim());
  return { id, city, name, lat: +lat, lng: +lng, minutes: +minutes, best, tags: tags.split(", ") };
});
