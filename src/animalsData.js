import { getRegionById } from './regions.js';

function makeAnimal(name, category, wikiTitle, lat, lng) {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    category,
    wikiTitle,
    lat,
    lng,
    source: 'atlas'
  };
}

export const REGION_ANIMALS = {
  'united-states': [
    makeAnimal('Bald Eagle', 'bird', 'Bald_eagle', 47.4, -121.2),
    makeAnimal('Bison', 'mammal', 'American_bison', 44.5, -110.5),
    makeAnimal('Grizzly Bear', 'mammal', 'Grizzly_bear', 48.2, -113.6),
    makeAnimal('Alligator', 'reptile', 'American_alligator', 26.2, -80.9),
    makeAnimal('Coyote', 'mammal', 'Coyote', 34.8, -111.7),
    makeAnimal('Raccoon', 'mammal', 'Raccoon', 39.2, -77.1),
    makeAnimal('Moose', 'mammal', 'Moose', 45.6, -69.2),
    makeAnimal('Manatee', 'sea', 'West_Indian_manatee', 28.8, -82.5),
    makeAnimal('Sea Otter', 'sea', 'Sea_otter', 36.6, -121.9),
    makeAnimal('Puma', 'mammal', 'Cougar', 39.1, -106.4),
    makeAnimal('Armadillo', 'mammal', 'Nine-banded_armadillo', 30.8, -97.6),
    makeAnimal('Prairie Dog', 'mammal', 'Prairie_dog', 43.8, -102.3),
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 42.3, -72.5),
    makeAnimal('Pelican', 'bird', 'Brown_pelican', 29.7, -90.2),
    makeAnimal('Roadrunner', 'bird', 'Greater_roadrunner', 32.3, -106.8),
    makeAnimal('Beaver', 'mammal', 'North_American_beaver', 44.2, -122.4),
    makeAnimal('Barn Owl', 'bird', 'Barn_owl', 40.4, -89.2),
    makeAnimal('Elk', 'mammal', 'Elk', 40.3, -105.6),
    makeAnimal('Bobcat', 'mammal', 'Bobcat', 35.4, -83.2),
    makeAnimal('Sea Turtle', 'reptile', 'Green_sea_turtle', 25.4, -80.3),
    makeAnimal('Wild Turkey', 'bird', 'Wild_turkey', 37.8, -84.5),
    makeAnimal('Black Bear', 'mammal', 'American_black_bear', 35.6, -83.5),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', 27.6, -82.8)
  ],

  florida: [
    makeAnimal('Alligator', 'reptile', 'American_alligator', 26.0, -80.7),
    makeAnimal('Manatee', 'sea', 'West_Indian_manatee', 28.9, -82.6),
    makeAnimal('Pelican', 'bird', 'Brown_pelican', 27.7, -82.7),
    makeAnimal('Flamingo', 'bird', 'American_flamingo', 25.2, -80.9),
    makeAnimal('Sea Turtle', 'reptile', 'Loggerhead_sea_turtle', 27.2, -80.2),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', 27.4, -82.7),
    makeAnimal('Panther', 'mammal', 'Florida_panther', 26.2, -81.4),
    makeAnimal('Black Bear', 'mammal', 'Florida_black_bear', 29.2, -81.7),
    makeAnimal('Bald Eagle', 'bird', 'Bald_eagle', 28.6, -81.1),
    makeAnimal('Osprey', 'bird', 'Osprey', 29.8, -81.3),
    makeAnimal('Heron', 'bird', 'Great_blue_heron', 26.5, -81.9),
    makeAnimal('Egret', 'bird', 'Great_egret', 25.8, -80.5),
    makeAnimal('Spoonbill', 'bird', 'Roseate_spoonbill', 25.1, -80.6),
    makeAnimal('Armadillo', 'mammal', 'Nine-banded_armadillo', 29.6, -82.3),
    makeAnimal('Raccoon', 'mammal', 'Raccoon', 30.4, -84.3),
    makeAnimal('Bobcat', 'mammal', 'Bobcat', 30.3, -85.9),
    makeAnimal('River Otter', 'sea', 'North_American_river_otter', 29.9, -82.8),
    makeAnimal('Crocodile', 'reptile', 'American_crocodile', 25.3, -80.4),
    makeAnimal('Gopher Tortoise', 'reptile', 'Gopher_tortoise', 28.1, -82.1),
    makeAnimal('Tree Frog', 'reptile', 'American_green_tree_frog', 29.4, -81.5),
    makeAnimal('Key Deer', 'mammal', 'Key_deer', 24.7, -81.4),
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 30.6, -86.8)
  ],

  washington: [
    makeAnimal('Orca', 'sea', 'Orca', 48.5, -123.1),
    makeAnimal('Bald Eagle', 'bird', 'Bald_eagle', 48.4, -122.4),
    makeAnimal('Salmon', 'sea', 'Chinook_salmon', 47.6, -122.4),
    makeAnimal('Black Bear', 'mammal', 'American_black_bear', 47.8, -123.6),
    makeAnimal('Grizzly Bear', 'mammal', 'Grizzly_bear', 48.7, -121.2),
    makeAnimal('Marmot', 'mammal', 'Olympic_marmot', 47.9, -123.4),
    makeAnimal('Elk', 'mammal', 'Roosevelt_elk', 47.7, -124.0),
    makeAnimal('Cougar', 'mammal', 'Cougar', 47.4, -121.4),
    makeAnimal('Mountain Goat', 'mammal', 'Mountain_goat', 46.8, -121.7),
    makeAnimal('Gray Wolf', 'mammal', 'Wolf', 48.6, -119.5),
    makeAnimal('Sea Otter', 'sea', 'Sea_otter', 48.1, -124.7),
    makeAnimal('Harbor Seal', 'sea', 'Harbor_seal', 47.3, -122.6),
    makeAnimal('Sea Lion', 'sea', 'California_sea_lion', 47.1, -124.1),
    makeAnimal('Puffin', 'bird', 'Tufted_puffin', 48.3, -124.6),
    makeAnimal('Heron', 'bird', 'Great_blue_heron', 47.5, -122.3),
    makeAnimal('Barn Owl', 'bird', 'Barn_owl', 46.4, -119.2),
    makeAnimal('Snowy Owl', 'bird', 'Snowy_owl', 48.7, -122.6),
    makeAnimal('Moose', 'mammal', 'Moose', 48.3, -117.3),
    makeAnimal('Beaver', 'mammal', 'North_American_beaver', 46.9, -122.8),
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 46.7, -121.8),
    makeAnimal('Bobcat', 'mammal', 'Bobcat', 46.1, -120.5),
    makeAnimal('Crab', 'sea', 'Dungeness_crab', 48.1, -123.0)
  ],

  'amazon-forest': [
    makeAnimal('Jaguar', 'mammal', 'Jaguar', -3.4, -62.2),
    makeAnimal('Sloth', 'mammal', 'Three-toed_sloth', -3.1, -60.0),
    makeAnimal('Toucan', 'bird', 'Toco_toucan', -5.8, -56.4),
    makeAnimal('Macaw', 'bird', 'Scarlet_macaw', -9.6, -69.4),
    makeAnimal('Capybara', 'mammal', 'Capybara', -6.2, -58.4),
    makeAnimal('Anaconda', 'reptile', 'Green_anaconda', -2.4, -65.8),
    makeAnimal('River Dolphin', 'sea', 'Amazon_river_dolphin', -3.5, -64.7),
    makeAnimal('Piranha', 'sea', 'Red-bellied_piranha', -4.8, -55.2),
    makeAnimal('Monkey', 'mammal', 'Howler_monkey', 1.6, -69.8),
    makeAnimal('Tree Frog', 'reptile', 'Poison_dart_frog', 0.9, -73.2),
    makeAnimal('Giant Otter', 'sea', 'Giant_otter', -5.5, -66.8),
    makeAnimal('Caiman', 'reptile', 'Spectacled_caiman', -8.4, -63.2),
    makeAnimal('Tapir', 'mammal', 'South_American_tapir', -9.8, -61.5),
    makeAnimal('Anteater', 'mammal', 'Giant_anteater', -11.2, -54.8),
    makeAnimal('Harpy Eagle', 'bird', 'Harpy_eagle', 2.4, -60.5),
    makeAnimal('Iguana', 'reptile', 'Green_iguana', 1.2, -53.4),
    makeAnimal('Ocelot', 'mammal', 'Ocelot', -7.8, -68.5),
    makeAnimal('Armadillo', 'mammal', 'Giant_armadillo', -12.1, -59.2),
    makeAnimal('Coati', 'mammal', 'South_American_coati', -10.4, -65.4),
    makeAnimal('Tamarin', 'mammal', 'Emperor_tamarin', -10.8, -70.8),
    makeAnimal('Ibis', 'bird', 'Scarlet_ibis', 2.8, -51.2),
    makeAnimal('Kingfisher', 'bird', 'Ringed_kingfisher', -1.9, -53.8)
  ],

  china: [
    makeAnimal('Panda', 'mammal', 'Giant_panda', 31.1, 103.5),
    makeAnimal('Red Panda', 'mammal', 'Red_panda', 27.9, 99.6),
    makeAnimal('Snow Leopard', 'mammal', 'Snow_leopard', 34.8, 95.4),
    makeAnimal('Golden Monkey', 'mammal', 'Golden_snub-nosed_monkey', 33.7, 107.8),
    makeAnimal('Yak', 'mammal', 'Wild_yak', 33.2, 88.5),
    makeAnimal('Crane', 'bird', 'Red-crowned_crane', 47.2, 124.2),
    makeAnimal('Alligator', 'reptile', 'Chinese_alligator', 30.9, 118.7),
    makeAnimal('Pangolin', 'mammal', 'Chinese_pangolin', 24.8, 114.2),
    makeAnimal('Bactrian Camel', 'mammal', 'Bactrian_camel', 41.2, 92.6),
    makeAnimal('Macaque', 'mammal', 'Rhesus_macaque', 25.6, 102.7),
    makeAnimal('Siberian Tiger', 'mammal', 'Siberian_tiger', 44.8, 129.5),
    makeAnimal('Pheasant', 'bird', 'Golden_pheasant', 32.5, 109.4),
    makeAnimal('River Dolphin', 'sea', 'Yangtze_finless_porpoise', 29.3, 115.9),
    makeAnimal('Moon Bear', 'mammal', 'Asian_black_bear', 29.8, 101.8),
    makeAnimal('Ibex', 'mammal', 'Siberian_ibex', 43.2, 84.5),
    makeAnimal('Wild Horse', 'mammal', 'Przewalski%27s_horse', 45.2, 89.2),
    makeAnimal('Pika', 'mammal', 'Plateau_pika', 36.2, 99.1),
    makeAnimal('Lynx', 'mammal', 'Eurasian_lynx', 46.5, 121.0),
    makeAnimal('Spoonbill', 'bird', 'Black-faced_spoonbill', 22.5, 114.0),
    makeAnimal('Salamander', 'reptile', 'Chinese_giant_salamander', 30.5, 110.2),
    makeAnimal('Antelope', 'mammal', 'Tibetan_antelope', 35.4, 85.2),
    makeAnimal('Kingfisher', 'bird', 'Common_kingfisher', 23.2, 110.4)
  ],

  'north-america': [
    makeAnimal('Bald Eagle', 'bird', 'Bald_eagle', 56.2, -133.5),
    makeAnimal('Polar Bear', 'mammal', 'Polar_bear', 63.5, -92.0),
    makeAnimal('Bison', 'mammal', 'American_bison', 44.6, -108.4),
    makeAnimal('Moose', 'mammal', 'Moose', 52.3, -72.5),
    makeAnimal('Grizzly Bear', 'mammal', 'Grizzly_bear', 61.8, -148.2),
    makeAnimal('Raccoon', 'mammal', 'Raccoon', 39.0, -84.5),
    makeAnimal('Coyote', 'mammal', 'Coyote', 32.5, -106.2),
    makeAnimal('Beaver', 'mammal', 'North_American_beaver', 49.5, -95.0),
    makeAnimal('Caribou', 'mammal', 'Reindeer', 65.2, -118.4),
    makeAnimal('Walrus', 'sea', 'Walrus', 63.8, -82.5),
    makeAnimal('Sea Otter', 'sea', 'Sea_otter', 37.2, -122.4),
    makeAnimal('Jaguar', 'mammal', 'Jaguar', 18.8, -90.4),
    makeAnimal('Monarch', 'bird', 'Monarch_butterfly', 19.6, -100.3),
    makeAnimal('Alligator', 'reptile', 'American_alligator', 27.2, -81.3),
    makeAnimal('Puffin', 'bird', 'Atlantic_puffin', 47.6, -53.2),
    makeAnimal('Armadillo', 'mammal', 'Nine-banded_armadillo', 28.4, -98.5),
    makeAnimal('Snowy Owl', 'bird', 'Snowy_owl', 60.5, -77.2),
    makeAnimal('Wolf', 'mammal', 'Wolf', 53.8, -117.6),
    makeAnimal('Flamingo', 'bird', 'American_flamingo', 21.4, -88.2),
    makeAnimal('Skunk', 'mammal', 'Striped_skunk', 41.5, -91.5),
    makeAnimal('Manatee', 'sea', 'West_Indian_manatee', 26.5, -81.8),
    makeAnimal('Pelican', 'bird', 'Brown_pelican', 25.0, -110.5),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', 26.8, -81.9)
  ],

  'south-america': [
    makeAnimal('Jaguar', 'mammal', 'Jaguar', -6.5, -62.0),
    makeAnimal('Toucan', 'bird', 'Toco_toucan', -14.5, -56.2),
    makeAnimal('Llama', 'mammal', 'Llama', -16.5, -68.2),
    makeAnimal('Alpaca', 'mammal', 'Alpaca', -13.8, -71.5),
    makeAnimal('Sloth', 'mammal', 'Three-toed_sloth', -3.2, -60.5),
    makeAnimal('Capybara', 'mammal', 'Capybara', -20.2, -57.5),
    makeAnimal('Macaw', 'bird', 'Scarlet_macaw', -9.8, -69.5),
    makeAnimal('Condor', 'bird', 'Andean_condor', -33.2, -70.1),
    makeAnimal('Penguin', 'bird', 'Magellanic_penguin', -44.2, -65.4),
    makeAnimal('Tapir', 'mammal', 'South_American_tapir', -11.2, -50.4),
    makeAnimal('Giant Otter', 'sea', 'Giant_otter', -5.4, -66.5),
    makeAnimal('Anteater', 'mammal', 'Giant_anteater', -17.5, -48.2),
    makeAnimal('Armadillo', 'mammal', 'Giant_armadillo', -23.5, -59.5),
    makeAnimal('Anaconda', 'reptile', 'Green_anaconda', 5.2, -66.5),
    makeAnimal('Flamingo', 'bird', 'Andean_flamingo', -22.5, -67.8),
    makeAnimal('Puma', 'mammal', 'Cougar', -48.5, -72.8),
    makeAnimal('Iguana', 'reptile', 'Marine_iguana', -0.7, -80.2),
    makeAnimal('Monkey', 'mammal', 'Howler_monkey', 7.4, -73.2),
    makeAnimal('Dolphin', 'sea', 'Amazon_river_dolphin', -3.4, -64.8),
    makeAnimal('Piranha', 'sea', 'Red-bellied_piranha', -8.2, -54.5),
    makeAnimal('Rhea', 'bird', 'Greater_rhea', -34.5, -59.2),
    makeAnimal('Tree Frog', 'reptile', 'Poison_dart_frog', 3.5, -76.5)
  ],

  asia: [
    makeAnimal('Panda', 'mammal', 'Giant_panda', 31.2, 103.5),
    makeAnimal('Tiger', 'mammal', 'Bengal_tiger', 22.8, 84.5),
    makeAnimal('Elephant', 'mammal', 'Asian_elephant', 14.2, 101.2),
    makeAnimal('Orangutan', 'mammal', 'Orangutan', 0.6, 114.5),
    makeAnimal('Snow Leopard', 'mammal', 'Snow_leopard', 37.5, 76.5),
    makeAnimal('Peacock', 'bird', 'Indian_peafowl', 26.2, 74.8),
    makeAnimal('Camel', 'mammal', 'Bactrian_camel', 43.5, 104.5),
    makeAnimal('Komodo Dragon', 'reptile', 'Komodo_dragon', -5.5, 119.5),
    makeAnimal('Red Panda', 'mammal', 'Red_panda', 27.6, 88.2),
    makeAnimal('Crane', 'bird', 'Red-crowned_crane', 43.2, 144.2),
    makeAnimal('Yak', 'mammal', 'Wild_yak', 33.4, 86.2),
    makeAnimal('Rhino', 'mammal', 'Indian_rhinoceros', 26.6, 93.2),
    makeAnimal('Sun Bear', 'mammal', 'Sun_bear', 3.8, 102.4),
    makeAnimal('Cobra', 'reptile', 'King_cobra', 16.5, 97.5),
    makeAnimal('Macaque', 'mammal', 'Japanese_macaque', 36.7, 138.4),
    makeAnimal('Gibbon', 'mammal', 'Lar_gibbon', 18.5, 99.2),
    makeAnimal('Flamingo', 'bird', 'Greater_flamingo', 23.8, 69.5),
    makeAnimal('Saiga', 'mammal', 'Saiga_antelope', 48.2, 66.5),
    makeAnimal('Hornbill', 'bird', 'Great_hornbill', 12.4, 99.8),
    makeAnimal('Tapir', 'mammal', 'Malayan_tapir', 2.5, 103.0),
    makeAnimal('Seal', 'sea', 'Baikal_seal', 53.5, 108.2),
    makeAnimal('Dugong', 'sea', 'Dugong', 9.5, 124.2),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', 12.5, 121.0)
  ],

  africa: [
    makeAnimal('Lion', 'mammal', 'Lion', -2.5, 34.8),
    makeAnimal('Elephant', 'mammal', 'African_bush_elephant', -18.8, 24.5),
    makeAnimal('Giraffe', 'mammal', 'Giraffe', -1.4, 36.8),
    makeAnimal('Zebra', 'mammal', 'Plains_zebra', -2.1, 35.2),
    makeAnimal('Hippo', 'mammal', 'Hippopotamus', 1.8, 31.8),
    makeAnimal('Cheetah', 'mammal', 'Cheetah', -21.2, 17.5),
    makeAnimal('Gorilla', 'mammal', 'Mountain_gorilla', -1.4, 29.5),
    makeAnimal('Rhino', 'mammal', 'Black_rhinoceros', -19.2, 15.8),
    makeAnimal('Leopard', 'mammal', 'African_leopard', -24.2, 31.5),
    makeAnimal('Lemur', 'mammal', 'Ring-tailed_lemur', -21.8, 46.8),
    makeAnimal('Flamingo', 'bird', 'Lesser_flamingo', -0.4, 36.1),
    makeAnimal('Ostrich', 'bird', 'Common_ostrich', -23.5, 21.8),
    makeAnimal('Chimpanzee', 'mammal', 'Chimpanzee', 5.2, -5.4),
    makeAnimal('Meerkat', 'mammal', 'Meerkat', -26.8, 21.2),
    makeAnimal('Crocodile', 'reptile', 'Nile_crocodile', 12.2, 32.5),
    makeAnimal('Camel', 'mammal', 'Dromedary', 22.5, 8.4),
    makeAnimal('Hyena', 'mammal', 'Spotted_hyena', 9.2, 39.4),
    makeAnimal('Warthog', 'mammal', 'Common_warthog', -14.8, 28.2),
    makeAnimal('Baboon', 'mammal', 'Olive_baboon', 11.4, 15.8),
    makeAnimal('Penguin', 'bird', 'African_penguin', -34.1, 18.5),
    makeAnimal('Gazelle', 'mammal', 'Thomson%27s_gazelle', -3.2, 36.4),
    makeAnimal('Chameleon', 'reptile', 'Panther_chameleon', -15.5, 49.6),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', -33.5, 25.6)
  ],

  europe: [
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 51.5, 0.5),
    makeAnimal('Hedgehog', 'mammal', 'European_hedgehog', 52.4, 9.8),
    makeAnimal('Brown Bear', 'mammal', 'Eurasian_brown_bear', 62.5, 27.5),
    makeAnimal('Wolf', 'mammal', 'Wolf', 45.8, 24.8),
    makeAnimal('Reindeer', 'mammal', 'Reindeer', 67.5, 25.2),
    makeAnimal('Swan', 'bird', 'Mute_swan', 55.6, 12.5),
    makeAnimal('Stork', 'bird', 'White_stork', 50.2, 19.4),
    makeAnimal('Lynx', 'mammal', 'Eurasian_lynx', 49.1, 20.2),
    makeAnimal('Badger', 'mammal', 'European_badger', 53.2, -2.5),
    makeAnimal('Ibex', 'mammal', 'Alpine_ibex', 46.2, 7.8),
    makeAnimal('Squirrel', 'mammal', 'Red_squirrel', 54.5, -3.1),
    makeAnimal('Barn Owl', 'bird', 'Barn_owl', 48.5, 2.5),
    makeAnimal('Puffin', 'bird', 'Atlantic_puffin', 60.1, -1.2),
    makeAnimal('Wild Boar', 'mammal', 'Wild_boar', 47.4, 15.2),
    makeAnimal('Flamingo', 'bird', 'Greater_flamingo', 43.5, 4.5),
    makeAnimal('Deer', 'mammal', 'Red_deer', 57.1, -4.6),
    makeAnimal('Otter', 'sea', 'Eurasian_otter', 57.8, 15.2),
    makeAnimal('Seal', 'sea', 'Harbor_seal', 59.2, 4.8),
    makeAnimal('Robin', 'bird', 'European_robin', 50.8, 4.2),
    makeAnimal('Eagle', 'bird', 'Golden_eagle', 46.8, 11.4),
    makeAnimal('Rabbit', 'mammal', 'European_rabbit', 40.2, -3.8),
    makeAnimal('Pelican', 'bird', 'Great_white_pelican', 45.1, 29.2),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', 38.5, 14.5)
  ],

  australia: [
    makeAnimal('Kangaroo', 'mammal', 'Red_kangaroo', -25.2, 134.5),
    makeAnimal('Koala', 'mammal', 'Koala', -33.5, 150.2),
    makeAnimal('Wombat', 'mammal', 'Common_wombat', -37.2, 145.6),
    makeAnimal('Platypus', 'mammal', 'Platypus', -42.1, 146.5),
    makeAnimal('Emu', 'bird', 'Emu', -28.5, 122.4),
    makeAnimal('Echidna', 'mammal', 'Short-beaked_echidna', -34.8, 138.8),
    makeAnimal('Wallaby', 'mammal', 'Swamp_wallaby', -27.2, 152.1),
    makeAnimal('Dingo', 'mammal', 'Dingo', -24.8, 128.6),
    makeAnimal('Kookaburra', 'bird', 'Laughing_kookaburra', -35.2, 148.9),
    makeAnimal('Cockatoo', 'bird', 'Sulphur-crested_cockatoo', -31.8, 149.2),
    makeAnimal('Crocodile', 'reptile', 'Saltwater_crocodile', -12.6, 132.8),
    makeAnimal('Cassowary', 'bird', 'Southern_cassowary', -17.5, 145.8),
    makeAnimal('Quokka', 'mammal', 'Quokka', -32.0, 115.5),
    makeAnimal('Penguin', 'bird', 'Little_penguin', -38.5, 145.2),
    makeAnimal('Sea Turtle', 'reptile', 'Green_sea_turtle', -16.8, 146.2),
    makeAnimal('Dolphin', 'sea', 'Bottlenose_dolphin', -25.8, 113.8),
    makeAnimal('Pelican', 'bird', 'Australian_pelican', -35.5, 139.2),
    makeAnimal('Black Swan', 'bird', 'Black_swan', -31.9, 116.0),
    makeAnimal('Sugar Glider', 'mammal', 'Sugar_glider', -29.2, 151.4),
    makeAnimal('Bilby', 'mammal', 'Greater_bilby', -21.5, 133.2),
    makeAnimal('Dugong', 'sea', 'Dugong', -24.5, 113.9),
    makeAnimal('Lizard', 'reptile', 'Frilled_lizard', -14.2, 131.5)
  ],

  antarctica: [
    makeAnimal('Emperor Penguin', 'bird', 'Emperor_penguin', -75.5, -18.0),
    makeAnimal('Adelie Penguin', 'bird', 'Ad%C3%A9lie_penguin', -66.5, 112.0),
    makeAnimal('Chinstrap', 'bird', 'Chinstrap_penguin', -63.2, -57.5),
    makeAnimal('Gentoo Penguin', 'bird', 'Gentoo_penguin', -64.8, -62.8),
    makeAnimal('King Penguin', 'bird', 'King_penguin', -61.8, -45.5),
    makeAnimal('Macaroni', 'bird', 'Macaroni_penguin', -62.4, 65.0),
    makeAnimal('Leopard Seal', 'sea', 'Leopard_seal', -66.8, -66.5),
    makeAnimal('Weddell Seal', 'sea', 'Weddell_seal', -77.2, 128.0),
    makeAnimal('Elephant Seal', 'sea', 'Southern_elephant_seal', -62.2, -26.0),
    makeAnimal('Crabeater Seal', 'sea', 'Crabeater_seal', -69.5, -92.0),
    makeAnimal('Ross Seal', 'sea', 'Ross_seal', -71.5, 18.0),
    makeAnimal('Fur Seal', 'sea', 'Antarctic_fur_seal', -62.0, -78.0),
    makeAnimal('Orca', 'sea', 'Orca', -65.5, 42.0),
    makeAnimal('Blue Whale', 'sea', 'Blue_whale', -64.2, 92.0),
    makeAnimal('Humpback', 'sea', 'Humpback_whale', -64.5, -108.0),
    makeAnimal('Minke Whale', 'sea', 'Antarctic_minke_whale', -68.2, 74.0),
    makeAnimal('Sperm Whale', 'sea', 'Sperm_whale', -63.5, 15.0),
    makeAnimal('Albatross', 'bird', 'Wandering_albatross', -61.6, -98.0),
    makeAnimal('Snow Petrel', 'bird', 'Snow_petrel', -71.0, -3.5),
    makeAnimal('Skua', 'bird', 'South_polar_skua', -74.5, 58.0),
    makeAnimal('Tern', 'bird', 'Antarctic_tern', -63.8, 122.0),
    makeAnimal('Cormorant', 'bird', 'Antarctic_shag', -65.2, -48.0)
  ],

  japan: [
    makeAnimal('Snow Monkey', 'mammal', 'Japanese_macaque', 36.7, 138.4),
    makeAnimal('Crane', 'bird', 'Red-crowned_crane', 43.1, 144.3),
    makeAnimal('Sika Deer', 'mammal', 'Sika_deer', 34.7, 135.8),
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 43.8, 142.4),
    makeAnimal('Tanuki', 'mammal', 'Japanese_raccoon_dog', 35.8, 139.2),
    makeAnimal('Brown Bear', 'mammal', 'Ussuri_brown_bear', 43.5, 144.8),
    makeAnimal('Serow', 'mammal', 'Japanese_serow', 36.4, 137.5),
    makeAnimal('Black Bear', 'mammal', 'Asian_black_bear', 38.2, 140.4),
    makeAnimal('Wild Boar', 'mammal', 'Wild_boar', 33.8, 133.5),
    makeAnimal('Flying Squirrel', 'mammal', 'Japanese_dwarf_flying_squirrel', 43.2, 143.1),
    makeAnimal('Swan', 'bird', 'Whooper_swan', 41.2, 141.1),
    makeAnimal('Eagle', 'bird', 'Steller%27s_sea_eagle', 44.1, 145.1),
    makeAnimal('Kingfisher', 'bird', 'Common_kingfisher', 35.1, 136.9),
    makeAnimal('Owl', 'bird', 'Blakiston%27s_fish_owl', 43.6, 144.5),
    makeAnimal('Pheasant', 'bird', 'Green_pheasant', 35.4, 138.7),
    makeAnimal('Salamander', 'reptile', 'Japanese_giant_salamander', 35.2, 134.8),
    makeAnimal('Sea Turtle', 'reptile', 'Loggerhead_sea_turtle', 31.8, 131.4),
    makeAnimal('Crab', 'sea', 'Japanese_spider_crab', 34.9, 138.9),
    makeAnimal('Dolphin', 'sea', 'Indo-Pacific_bottlenose_dolphin', 32.5, 130.1),
    makeAnimal('Hare', 'mammal', 'Japanese_hare', 37.5, 139.8),
    makeAnimal('Heron', 'bird', 'Grey_heron', 34.9, 135.4),
    makeAnimal('Ibis', 'bird', 'Crested_ibis', 38.0, 138.3)
  ],

  brazil: [
    makeAnimal('Jaguar', 'mammal', 'Jaguar', -16.5, -56.8),
    makeAnimal('Toucan', 'bird', 'Toco_toucan', -14.2, -49.5),
    makeAnimal('Macaw', 'bird', 'Hyacinth_macaw', -18.8, -56.4),
    makeAnimal('Sloth', 'mammal', 'Brown-throated_sloth', -3.1, -60.2),
    makeAnimal('Capybara', 'mammal', 'Capybara', -20.5, -54.6),
    makeAnimal('Tapir', 'mammal', 'South_American_tapir', -9.8, -63.5),
    makeAnimal('Anteater', 'mammal', 'Giant_anteater', -17.9, -47.8),
    makeAnimal('River Dolphin', 'sea', 'Amazon_river_dolphin', -3.4, -64.5),
    makeAnimal('Giant Otter', 'sea', 'Giant_otter', -17.2, -57.2),
    makeAnimal('Caiman', 'reptile', 'Yacare_caiman', -19.2, -57.4),
    makeAnimal('Tamarin', 'mammal', 'Golden_lion_tamarin', -22.5, -42.3),
    makeAnimal('Maned Wolf', 'mammal', 'Maned_wolf', -15.8, -47.2),
    makeAnimal('Armadillo', 'mammal', 'Brazilian_three-banded_armadillo', -11.4, -40.8),
    makeAnimal('Anaconda', 'reptile', 'Green_anaconda', -5.6, -66.2),
    makeAnimal('Harpy Eagle', 'bird', 'Harpy_eagle', -4.2, -55.4),
    makeAnimal('Flamingo', 'bird', 'American_flamingo', 0.8, -50.2),
    makeAnimal('Sea Turtle', 'reptile', 'Hawksbill_sea_turtle', -12.6, -38.1),
    makeAnimal('Coati', 'mammal', 'South_American_coati', -25.6, -54.4),
    makeAnimal('Monkey', 'mammal', 'Black_howler', -13.2, -59.5),
    makeAnimal('Ibis', 'bird', 'Scarlet_ibis', -2.5, -44.2),
    makeAnimal('Ocelot', 'mammal', 'Ocelot', -7.8, -68.5),
    makeAnimal('Tree Frog', 'reptile', 'Leaf_frog', -1.8, -48.5)
  ],

  india: [
    makeAnimal('Bengal Tiger', 'mammal', 'Bengal_tiger', 21.8, 79.4),
    makeAnimal('Elephant', 'mammal', 'Indian_elephant', 11.6, 76.6),
    makeAnimal('Peacock', 'bird', 'Indian_peafowl', 26.8, 75.8),
    makeAnimal('Rhino', 'mammal', 'Indian_rhinoceros', 26.6, 93.3),
    makeAnimal('Lion', 'mammal', 'Asiatic_lion', 21.1, 70.8),
    makeAnimal('Leopard', 'mammal', 'Indian_leopard', 25.1, 73.5),
    makeAnimal('Sloth Bear', 'mammal', 'Sloth_bear', 15.3, 76.4),
    makeAnimal('Snow Leopard', 'mammal', 'Snow_leopard', 33.8, 77.5),
    makeAnimal('Red Panda', 'mammal', 'Red_panda', 27.2, 88.4),
    makeAnimal('Gharial', 'reptile', 'Gharial', 26.7, 78.9),
    makeAnimal('Monkey', 'mammal', 'Hanuman_langur', 27.1, 77.9),
    makeAnimal('Flamingo', 'bird', 'Greater_flamingo', 23.8, 69.8),
    makeAnimal('Cobra', 'reptile', 'Indian_cobra', 18.5, 73.8),
    makeAnimal('Deer', 'mammal', 'Chital', 22.3, 80.6),
    makeAnimal('Dolphin', 'sea', 'Ganges_river_dolphin', 25.6, 85.1),
    makeAnimal('Hornbill', 'bird', 'Great_hornbill', 10.3, 76.8),
    makeAnimal('Kingfisher', 'bird', 'White-throated_kingfisher', 19.2, 72.9),
    makeAnimal('Camel', 'mammal', 'Dromedary', 26.9, 70.9),
    makeAnimal('Sea Turtle', 'reptile', 'Olive_ridley_sea_turtle', 20.6, 86.9),
    makeAnimal('Blackbuck', 'mammal', 'Blackbuck', 22.1, 72.1),
    makeAnimal('Mongoose', 'mammal', 'Indian_grey_mongoose', 24.5, 81.3),
    makeAnimal('Crane', 'bird', 'Sarus_crane', 27.2, 77.5)
  ],

  canada: [
    makeAnimal('Beaver', 'mammal', 'North_American_beaver', 46.2, -78.5),
    makeAnimal('Moose', 'mammal', 'Moose', 48.5, -88.2),
    makeAnimal('Polar Bear', 'mammal', 'Polar_bear', 58.8, -94.1),
    makeAnimal('Caribou', 'mammal', 'Reindeer', 64.2, -112.4),
    makeAnimal('Grizzly Bear', 'mammal', 'Grizzly_bear', 52.8, -118.2),
    makeAnimal('Loon', 'bird', 'Common_loon', 45.6, -78.2),
    makeAnimal('Canada Goose', 'bird', 'Canada_goose', 49.8, -97.1),
    makeAnimal('Snowy Owl', 'bird', 'Snowy_owl', 62.4, -75.8),
    makeAnimal('Arctic Fox', 'mammal', 'Arctic_fox', 66.5, -85.2),
    makeAnimal('Beluga', 'sea', 'Beluga_whale', 58.9, -94.2),
    makeAnimal('Orca', 'sea', 'Orca', 50.5, -126.8),
    makeAnimal('Bighorn Sheep', 'mammal', 'Bighorn_sheep', 51.2, -115.6),
    makeAnimal('Bald Eagle', 'bird', 'Bald_eagle', 49.6, -125.2),
    makeAnimal('Lynx', 'mammal', 'Canada_lynx', 56.4, -108.5),
    makeAnimal('Wolf', 'mammal', 'Wolf', 54.2, -122.6),
    makeAnimal('Puffin', 'bird', 'Atlantic_puffin', 47.6, -54.2),
    makeAnimal('Bison', 'mammal', 'Wood_bison', 59.5, -112.2),
    makeAnimal('Muskox', 'mammal', 'Muskox', 67.8, -102.5),
    makeAnimal('Red Fox', 'mammal', 'Red_fox', 46.4, -63.1),
    makeAnimal('Harp Seal', 'sea', 'Harp_seal', 47.4, -61.8),
    makeAnimal('Salmon', 'sea', 'Sockeye_salmon', 50.8, -119.5),
    makeAnimal('Black Bear', 'mammal', 'American_black_bear', 45.8, -66.5)
  ],

  kenya: [
    makeAnimal('Lion', 'mammal', 'Lion', -1.4, 35.2),
    makeAnimal('Giraffe', 'mammal', 'Giraffe', -1.3, 36.8),
    makeAnimal('Zebra', 'mammal', 'Plains_zebra', -1.5, 35.1),
    makeAnimal('Elephant', 'mammal', 'African_bush_elephant', -2.6, 37.3),
    makeAnimal('Cheetah', 'mammal', 'Cheetah', 0.6, 37.5),
    makeAnimal('Rhino', 'mammal', 'Black_rhinoceros', -0.4, 36.1),
    makeAnimal('Flamingo', 'bird', 'Lesser_flamingo', -0.4, 36.1),
    makeAnimal('Hippo', 'mammal', 'Hippopotamus', -0.8, 36.3),
    makeAnimal('Leopard', 'mammal', 'African_leopard', 0.1, 37.1),
    makeAnimal('Ostrich', 'bird', 'Common_ostrich', 0.8, 37.8),
    makeAnimal('Wildebeest', 'mammal', 'Blue_wildebeest', -1.6, 35.3),
    makeAnimal('Hyena', 'mammal', 'Spotted_hyena', -2.2, 37.8),
    makeAnimal('Gazelle', 'mammal', 'Thomson%27s_gazelle', -1.2, 36.5),
    makeAnimal('Warthog', 'mammal', 'Common_warthog', -2.9, 38.4),
    makeAnimal('Baboon', 'mammal', 'Olive_baboon', 0.3, 36.0),
    makeAnimal('Crocodile', 'reptile', 'Nile_crocodile', 3.4, 36.1),
    makeAnimal('Impala', 'mammal', 'Impala', -2.4, 37.9),
    makeAnimal('Pelican', 'bird', 'Great_white_pelican', 0.5, 36.1),
    makeAnimal('Buffalo', 'mammal', 'African_buffalo', -0.2, 36.9),
    makeAnimal('Oryx', 'mammal', 'East_African_oryx', 0.7, 37.6),
    makeAnimal('Monkey', 'mammal', 'Vervet_monkey', -4.2, 39.5),
    makeAnimal('Sea Turtle', 'reptile', 'Green_sea_turtle', -3.3, 40.1)
  ]
};

export function getBackupAnimalsForRegion(regionId) {
  const pool = REGION_ANIMALS[regionId];
  const chosen = pool && pool.length > 0 ? pool : REGION_ANIMALS['united-states'];
  return chosen.map((animal, index) => ({
    ...animal,
    popularity: Math.max(100_000, 10_000_000 - index * 100_000)
  }));
}

export function getBackupAnimalsNearBounds(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 2) {
    return getBackupAnimalsForRegion('united-states');
  }
  const [[south, west], [north, east]] = bounds;
  const seen = new Set();
  const inside = [];

  for (const list of Object.values(REGION_ANIMALS)) {
    for (const animal of list) {
      if (
        animal.lat >= south &&
        animal.lat <= north &&
        animal.lng >= west &&
        animal.lng <= east &&
        !seen.has(animal.name.toLowerCase())
      ) {
        seen.add(animal.name.toLowerCase());
        const idx = inside.length;
        inside.push({
          ...animal,
          popularity: Math.max(10_000, 50_000 - idx * 1_000)
        });
      }
    }
  }

  if (inside.length >= 10) {
    return inside;
  }

  const centerLat = (south + north) / 2;
  const centerLng = (west + east) / 2;
  const all = [];
  for (const list of Object.values(REGION_ANIMALS)) {
    for (const animal of list) {
      if (!seen.has(animal.name.toLowerCase())) {
        seen.add(animal.name.toLowerCase());
        const dist = Math.hypot(animal.lat - centerLat, animal.lng - centerLng);
        all.push({ animal, dist });
      }
    }
  }
  all.sort((a, b) => a.dist - b.dist);

  const combined = [...inside];
  let fallbackIdx = 0;
  for (const entry of all) {
    if (combined.length >= 22) break;
    // Place borrowed fallback animals neatly inside the custom place bounds.
    const idx = combined.length;
    const cols = 4;
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const lat = south + ((row + 0.5) / 6) * (north - south);
    const lng = west + ((col + 0.5) / cols) * (east - west);
    combined.push({
      ...entry.animal,
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
      popularity: Math.max(100, 1_000 - fallbackIdx * 20),
      isBorrowedFallback: true
    });
    fallbackIdx += 1;
  }
  return combined;
}

export function getRegionBoundsCheck(regionId) {
  const region = getRegionById(regionId);
  return region.bounds;
}
