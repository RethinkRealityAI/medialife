// Everything the deck lists, in one place. To hide a project, delete its line (or set hide: true).
//   t title · c who it is for · s status · k filter group · m media (a clip in media/ or a full path; its poster is
//   the same name in .webp) · i still instead of a clip · fit 'contain' shows the whole picture on `bg`
//   d one line for the tile · more the longer text in the pop-up · url public link (gets a Try it button and a QR
//   from qr/<qr>.svg). No url = "Ask for a demo". Pitch concepts never get a public link here.
// Status words: Live · Campaign · Original (our own) · Concept (built by us, not commissioned) · Demo · In development

export const FORMATS = [
  { t: 'Art that comes alive', m: '/home/ar/one-piece.mp4', poster: 'media/onepiece.webp', c: 'Image tracking', d: 'Point at a poster, tee or pack and the artwork starts to move.', more: 'The printed artwork is the trigger. No codes over the art are needed once the page is open: the camera recognises the print and the animation sits exactly on top of it.', go: 'print' },
  { t: 'Characters in your world', m: 'media/cola-street.mp4', c: 'World tracking', d: 'A character steps into any street or room and stays put.', more: 'The phone maps the ground and keeps the character standing on it while the fan walks around, plays and films. This clip was filmed by a phone on a real street.', go: 'arcade' },
  { t: 'Wear the character', m: 'media/booth.mp4', c: 'Face tracking', d: 'Hats, shades, face paint and photo strips on the selfie camera.', more: 'Works on up to three faces at once. Fans take a photo, a clip or a four-shot strip, with the brand in every one.', url: '/evade/bobo-booth/', qr: 'booth' },
  { t: 'Paint the product', m: 'media/spray.mp4', c: 'Create + share', d: 'The phone becomes a spray can and the art sticks to the merch.', more: 'Every fan makes a one-off version of the product, with decals and colours, then shares it.', url: '/evade/spray-bobo/', qr: 'spray' },
  { t: 'Mini-games', m: 'media/hoops.mp4', c: 'Browser games', d: 'Games built on the IP that open straight from the product.', more: 'A can pops off the keychain, lands on the table and becomes a hoop. The game opens in the browser, so there is nothing to install.', url: '/evade/bobo-hoops/', qr: 'hoops' },
  { t: 'Look inside', m: 'media/xray.mp4', c: 'Depth effects', d: 'The print opens up and there is a world behind it.', more: 'The 3D scene sits inside the print, not on top of it, so the product looks hollow and full of things to play with.', url: '/evade/xray-bobo/', qr: 'xray' },
  { t: 'City-scale takeovers', m: '/fan-reactions/sakamoto-facade.mp4', c: 'Buildings + landmarks', d: 'Titles and characters painted across real buildings.', more: 'Sakamoto Days written across a storefront, seen and filmed through a phone.', go: 'sakamoto' },
  { t: 'Take over the sky', i: 'img/s-night.webp', c: 'Sky effects', d: 'The real sky turns into the night of your story.', more: 'The phone finds the sky and changes only that, so buildings and people stay in front.', url: '/evade/eclipse-night/', qr: 'night' },
  { t: 'Walk-in worlds', i: 'img/s-mlportal.webp', c: 'Portals', d: 'A door opens on the floor. Fans walk through it.', more: 'Step through and you are inside the world, with your own room still visible through the door behind you.', url: '/labs/medialife-portal/', qr: 'mlportal' },
  { t: 'Characters that talk back', i: 'img/spark-print.webp', c: 'Voice AI', d: 'They hear you, answer, and remember you next time.', more: 'A character climbs out of the print, talks by voice, sees your hand and hops onto your palm.', url: '/labs/wake-the-print/', qr: 'wake' },
];

export const EVADE = [
  { t: 'Cola Run', m: 'media/cola-night.mp4', d: 'Bobo in your street, collecting cans against the clock.', url: '/evade/cola-run/', qr: 'colarun', s: 'Live' },
  { t: 'Bobo Off the Chain', m: 'media/otc-bobo.mp4', d: 'Point at the keychain. Bobo jumps off, eats and plays.', url: '/evade/keychain-ar/', qr: 'otc', s: 'Live' },
  { t: 'Bobo Hoops', m: 'media/hoops.mp4', d: 'The can lands on your table. Sink ten balls in it.', url: '/evade/bobo-hoops/', qr: 'hoops', s: 'Live' },
  { t: 'Spray Bobo', m: 'media/spray.mp4', d: 'Your phone is the spray can. Paint the charm.', url: '/evade/spray-bobo/', qr: 'spray', s: 'Live' },
  { t: 'Spray Bobo Enhanced', m: 'media/sprayx.mp4', d: 'Place 3D pieces in the room and customise them.', url: '/evade/spray-bobo-enhanced/', qr: 'sprayx', s: 'Live' },
  { t: 'Bobo X-Ray', m: 'media/xray.mp4', d: 'The charm opens and shows what is inside.', url: '/evade/xray-bobo/', qr: 'xray', s: 'Live' },
  { t: 'Bobo Booth', m: 'media/booth.mp4', d: 'A selfie booth with the cat hat, shades and earrings.', url: '/evade/bobo-booth/', qr: 'booth', s: 'Live' },
  { t: 'Photo Beam', i: '/labs/img/photo-beam.webp', d: 'Beam a photo onto the merch itself.', url: '/evade/photo-beam/', qr: 'beam', s: 'Live' },
  { t: "Bobo's Portal", i: '/labs/img/bobo-portal.webp', d: "Walk through a door into Bobo's city.", url: '/evade/bobo-portal/', qr: 'portal', s: 'Live' },
  { t: 'Eclipse Night', i: '/labs/img/eclipse-night.webp', d: 'The can eclipses the moon in the real sky.', url: '/evade/eclipse-night/', qr: 'night', s: 'Live' },
  { t: 'Where is Bobo?', i: 'img/globe.webp', d: 'A live globe of every clip fans film.', url: '/evade/where-is-bobo/', qr: 'whereis', s: 'Live', live: '/evade/where-is-bobo/' },
  { t: 'Digital Collection', i: 'img/d-vault.webp', d: 'What you own, on display. The rest stays a hologram.', url: '/evade/vault/?owned=keychain', qr: 'vault', s: 'Live' },
];

export const GROUPS = [['all', 'Everything'], ['characters', 'Characters'], ['games', 'Games'], ['sports', 'Sports'], ['events', 'Events + travel'], ['worlds', 'Worlds + holograms'], ['print', 'Print + apparel']];

export const PROJECTS = [
  { t: 'Wake the Print', c: 'MEDIALIFE', s: 'Original', k: 'characters', i: 'img/spark-print.webp', d: 'Spark climbs out of the print and talks to you.', more: 'Our voice AI showcase. Spark sees your room, does what you ask, hops onto your palm and remembers you next time.', url: '/labs/wake-the-print/', qr: 'wake' },
  { t: 'Cheer Bear AR', c: 'Personality AI', s: 'In development', k: 'characters', i: 'img/d-cheer.webp', pos: '78% 30%', d: 'Call her, play with her, walk into her house.', more: 'Interactive call features powered by Personality AI voice, plus games, selfies and a house to walk into, all in the browser.' },
  { t: 'Happi AR', c: 'Japan Parade + Street Fair', s: 'Concept', k: 'characters', i: 'img/d-happi.webp', pos: '78% 30%', d: 'A parade mascot fans can meet, wear and pose with.', more: 'Meet Happi in 3D, place the mascot in your room, wear the hood in a selfie, or take a life-size cutout photo.' },
  { t: 'LOOT BREAK', c: 'TBH: Task Bar Hero', s: 'Concept', k: 'games', m: 'media/loot.mp4', d: 'A 60-second raid across your real desk.', more: 'Pixel heroes march along a taskbar that sits on your desk, and the player is the cursor. Rewards and discount codes are built in.' },
  { t: 'Brainrot Heist', c: 'Steal a Brainrot', s: 'Concept', k: 'games', i: 'img/heist-stage.webp', d: 'Scan a blind bag and the heist lands on your floor.', more: 'The toy pack is the trigger: characters jump out, a base appears on the floor and a 45-second game starts. Characters in the demo are our own placeholders.' },
  { t: 'Monkey Quest', c: 'Hypergalactic Monkey Quest', s: 'Concept', k: 'games', i: 'img/mq-key.webp', d: 'One enamel pin, two experiences, plus a pop-up.', more: 'Spray the pin in 3D, then launch it into the room at any size. The concept also covers a walk-through pop-up for the title campaign.' },
  { t: 'Monkey Quest pop-up', c: 'Hypergalactic Monkey Quest', s: 'Concept', k: 'events', i: '/monkey-quest/activated-retail/assets/mq_hero_display.webp', d: 'An activated display built in 3D before it is built for real.', more: 'Branded towers, screens and shelves, laid out in our 3D display builder so a partner can walk it first.' },
  { t: 'Fanatics Merch Try-On', c: 'Fanatics', s: 'Concept', k: 'sports', i: 'img/caps.webp', d: 'Try on the caps before you buy them.', more: 'Six hats on the selfie camera, with team face paint and a shareable photo.' },
  { t: 'Sixers Spray', c: 'Fanatics', s: 'Concept', k: 'sports', i: 'img/s-sixers.webp', pos: '50% 12%', d: 'Game-day graffiti on your own walls.', more: 'Hang team art on a wall, stamp it anywhere, or spray it in team colours.' },
  { t: 'Case Files', c: 'IZIGENIA', s: 'Concept', k: 'events', i: 'img/case-flyer.webp', pos: '50% 0%', d: 'A convention flyer that starts a detective case.', more: 'Scan the flyer, find the witnesses around the booth and crack the word. Characters in the demo are our own originals.' },
  { t: 'Vietnam, Activated', c: 'MEDIALIFE', s: 'Concept', k: 'events', i: 'img/s-viet.webp', pos: '50% 18%', d: 'Souvenir keychains you can drive, ride and explore.', more: 'Three souvenir keychains: a scooter you can drive, a train street and a map with a guide, all in one app-free page.' },
  { t: 'Holocast', c: 'MEDIALIFE', s: 'Original', k: 'worlds', i: '/labs/img/holocast.webp', d: 'A hologram on your floor, fed live from a control room.', more: 'Send notices, sketches, photos, polls and live video into every fan’s hologram at the same moment.', url: '/labs/holocast/', qr: 'holocast' },
  { t: 'MEDIALIFE Portal', c: 'MEDIALIFE', s: 'Original', k: 'worlds', i: '/labs/img/medialife-portal.webp', d: 'A door into a showroom of living merch.', more: 'Walk through the door, tap a piece on its plinth and a real fan clip plays above it.', url: '/labs/medialife-portal/', qr: 'mlportal' },
  { t: 'Moon Portal', c: 'MEDIALIFE', s: 'Demo', k: 'worlds', i: '/labs/img/moon-portal.webp', d: 'Step off your floor and onto the moon.', more: 'The base for our walk-in worlds.' },
  { t: 'Spray Studio', c: 'EVADE', s: 'Live', k: 'events', i: '/labs/img/spray-studio.webp', d: 'A big-screen paint booth, with fans’ phones as the cans.', more: 'Up to four phones join one touchscreen. Each creation gets a link and a QR to take home.' },
  { t: 'MEDIALIFE Spray', c: 'MEDIALIFE', s: 'Original', k: 'print', i: 'img/s-mlspray.webp', pos: '50% 22%', d: 'Paint the tee you are wearing.', more: 'Your phone is the spray can and the shirt print is the canvas.', url: '/labs/medialife-spray/', qr: 'mlspray' },
  { t: 'Sakamoto Days', c: 'Netflix', s: 'Campaign', k: 'print', m: '/fan-reactions/sakamoto-poster.mp4', d: 'Magazines, posters, stickers and standees.', more: 'The award-winning campaign across 150+ comic and manga retailers and three major conventions.', go: 'sakamoto' },
  { t: 'Sakamoto at Anime Expo', c: 'Netflix', s: 'Campaign', k: 'events', m: '/fan-reactions/sakamoto-street.mp4', d: 'A life-size Mr. Sakamoto in the hall.', more: 'He lands in a cloud of smoke, and fans line up to film with him.', go: 'sakamoto' },
  { t: 'ONE PIECE', c: 'Netflix + Den of Geek', s: 'Live', k: 'print', m: 'media/onepiece.mp4', d: 'The cover that jumps for joy.', more: 'Scan the poster and the art comes alive in the phone browser.', url: 'https://netflix.medialife.ai/', qr: 'onepiece' },
  { t: 'Terminator Zero', c: 'Den of Geek', s: 'Demo', k: 'print', m: 'media/geek.mp4', d: 'A magazine cover with a pulse.', more: 'Activated magazine cover from our print showcase.' },
  { t: 'The Dark Knight Returns', c: 'DC', s: 'Demo', k: 'print', i: 'img/darkknight.webp', d: 'A classic cover, activated.', more: 'Retail display, poster and magazine cover from our print showcase.' },
  { t: 'Brooklyn Nets', c: 'Basketball', s: 'Demo', k: 'sports', m: '/partner-kit/medialife/videos/card-brooklyn-nets.mp4', poster: 'img/p-nets.webp', d: 'A sketch card that drives to the basket.', more: 'Point at the card and the player breaks out of the drawing.' },
  { t: 'Trading cards', c: 'Sports', s: 'Demo', k: 'sports', m: '/partner-kit/medialife/videos/sticker-trading-cards.mp4', poster: 'img/p-cards.webp', d: 'Cards that play their own highlight.', more: 'Tap or scan a card and the player moves.' },
  { t: 'Shelf figures', c: 'Convention demo', s: 'Demo', k: 'characters', m: '/fan-reactions/figure-shelf.mp4', d: 'An extra character joins the bookshelf.', more: 'Drag her along the shelf and she stands with the real figures.' },
  { t: 'Bushido can', c: 'Bushido', s: 'Demo', k: 'print', i: '/labs/img/bushido-can.webp', fit: 'contain', bg: '#2b2725', d: 'A label that animates around the can.', more: 'Packaging as the trigger: the art plays around the curve of the can.' },
  { t: 'VVBG comic', c: 'VVBG Comics', s: 'Demo', k: 'print', m: '/labs/x/media/vvbg-comic-v4-d8b9e2aa.mp4', poster: '/labs/img/vvbg-comic.webp', d: 'A comic cover that plays as a motion comic.', more: 'Point at the cover and the pages play out panel by panel.' },
  { t: 'Anime apparel', c: 'Animebae', s: 'Campaign', k: 'print', m: '/fan-reactions/anime-nyc-tee.mp4', d: 'Tees that perform on the convention floor.', more: 'Creators and fans scanning activated tees at Anime NYC.' },
  { t: 'Talk to Misa', c: 'MEDIALIFE', s: 'Demo', k: 'characters', i: 'img/misa.webp', d: 'A chat character who answers and dances.', more: 'She stands on your floor, chats, and breaks into a dance when she hears the right word.' },
];
