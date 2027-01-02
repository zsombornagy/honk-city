export interface Release {
  /** Big change . new things . repairs */
  version: string;
  date: string;
  title: string;
  news: { icon: string; text: string }[];
}

/**
 * Every version of the game, newest first, in words for players. The first one is the version of the game:
 * a new release is a new entry here and the same number in package.json, and a test compares the two.
 */
export const RELEASES: [Release, ...Release[]] = [
  {
    version: '2.31.3',
    date: '2027-01-02',
    title: 'The goal counts',
    news: [
      { icon: '⚽', text: 'Ball in the stadium: a goal stays a goal, also when somebody opens a menu right after it.' },
      {
        icon: '🏳️',
        text: 'Whoever still has the break screen of the last game open cannot stop the next one by mistake any more.',
      },
      {
        icon: '🎮',
        text: 'With a controller, the steering wheel or the keys you never land on a button that nobody can see.',
      },
      { icon: '🌀', text: 'Drift duel: the very last slide counts too, even if you leave right after the last gate.' },
    ],
  },
  {
    version: '2.31.2',
    date: '2027-01-02',
    title: 'Every coin counts',
    news: [
      {
        icon: '🪙',
        text: 'Coins for near misses, drifts and bus rides are kept at once, even if the computer goes off right after.',
      },
      {
        icon: '🏟️',
        text: 'Playing together: dents of computer drivers never disappear again because a message came late.',
      },
      { icon: '🚗', text: 'No lost cars stay on the roads when you go from a big game into a smaller one.' },
    ],
  },
  {
    version: '2.31.1',
    date: '2027-01-02',
    title: 'Fair for everybody',
    news: [
      { icon: '💥', text: 'Nobody wins a demolition derby by hiding in a menu: after 15 seconds of it you are out.' },
      { icon: '🚨', text: 'A chase without an end pays you as well when you say yes to the game of a friend.' },
      { icon: '🎨', text: 'Nobody falls out of their plane in the middle of Paint in the sky any more.' },
      {
        icon: '💾',
        text: 'The game is open in two windows? The old one never writes over what you have earned in the new one.',
      },
    ],
  },
  {
    version: '2.31.0',
    date: '2027-01-02',
    title: 'The goods train',
    news: [
      {
        icon: '🏗️',
        text: 'Every station has a crane now. Drive the Kettle Express, and it loads goods on your last waggon.',
      },
      { icon: '📦', text: 'Three stations further on somebody waits for them, and pays.' },
      { icon: '🥚', text: 'Giant eggs break when you brake too hard!' },
      { icon: '🧊', text: 'Ice from the lake melts on the way, and castle stones are heavy.' },
    ],
  },
  {
    version: '2.30.1',
    date: '2027-01-02',
    title: 'Beautiful or fast',
    news: [
      { icon: '✨', text: 'After a slow moment the picture gets beautiful again by itself.' },
      { icon: '🏎️', text: 'You decide: Settings → Picture has “Beautiful” and “Fast” now.' },
      { icon: '🐢', text: 'On a slow computer the game remembers what works, and starts smoothly next time.' },
    ],
  },
  {
    version: '2.30.0',
    date: '2027-01-02',
    title: 'Window shopping',
    news: [
      {
        icon: '🧸',
        text: 'Look into the shops! Each one sells something else now: teddies, cakes, books, flowers or bicycles.',
      },
      { icon: '🔥', text: 'At Pizza Boing the fire burns in the oven, and the pizzas wait on the tables.' },
      { icon: '🛋️', text: 'Tall houses have a lobby behind the glass, with a sofa and a front desk.' },
      { icon: '🌙', text: 'It looks best in the evening, when the shops are bright and the street is dark.' },
    ],
  },
  {
    version: '2.29.2',
    date: '2027-01-02',
    title: 'The next stop',
    news: [
      { icon: '🚏', text: 'Bus stops in Honk City! Drive the bus, let people get in, and bring them to another stop.' },
      { icon: '🦓', text: 'People cross the streets on zebras. They look to both sides, and the other cars wait.' },
      { icon: '🅿️', text: 'Cars park at the kerb. Somebody gets out, has something to do, and comes back.' },
      { icon: '↩️', text: 'Are you standing in the way? The other cars go around you now, when nobody comes.' },
      { icon: '🤝', text: 'People run away from a car that slides, and help each other up.' },
    ],
  },
  {
    version: '2.29.1',
    date: '2027-01-02',
    title: 'Bring an umbrella',
    news: [
      {
        icon: '🌧️',
        text: 'Weather! Most of the time the sun shines. But sometimes clouds gather, and then it rains for a while.',
      },
      { icon: '🛞', text: 'Wet roads are slippery: brake earlier. Racing tyres hate the rain.' },
      { icon: '❄️', text: 'In cold nights there is ice, most of all up in the mountains. On ice everybody drifts.' },
      { icon: '🌫️', text: 'Some mornings are so foggy that you only see the next houses.' },
      { icon: '🌈', text: 'After the rain, look away from the sun.' },
      { icon: '🍕', text: 'In bad weather jobs give you more time, and people give you a bigger tip.' },
    ],
  },
  {
    version: '2.29.0',
    date: '2027-01-02',
    title: 'Sideways',
    news: [
      {
        icon: '🌀',
        text: 'Drift points! Steer into a bend and pull the handbrake. The wider and the faster, the more points.',
      },
      {
        icon: '✖️',
        text: 'Swing to the other side straight away, and all your points are multiplied, up to five times.',
      },
      {
        icon: '💥',
        text: 'But they are only safe when you drive straight again. Whoever bumps into something loses them.',
      },
      { icon: '🥇', text: 'Three courses with medals for drifting: on the speedway, and up and down the mountains.' },
      { icon: '👥', text: 'With others: a drift duel. The most points win, and not the first one at the end.' },
    ],
  },
  {
    version: '2.28.0',
    date: '2027-01-02',
    title: 'Five stars',
    news: [
      {
        icon: '🚨',
        text: 'The longer you get away, the more stars you have, and the more the police bring. And the more coins you get!',
      },
      { icon: '🚧', text: 'Road blocks always have a gap on one side. Spikes lie in your lane only.' },
      { icon: '🚁', text: 'At five stars a helicopter looks for you with its light. In a tunnel it sees nothing.' },
      { icon: '⏱️', text: 'New in Menu, Games, Police chase: as long as you can. What is your record?' },
      {
        icon: '🦝',
        text: 'With others: the getaway gang! All of you flee together, and you free whoever they stop.',
      },
      { icon: '📯', text: 'Cops and robbers: police who honk get a road block in front of the robber.' },
    ],
  },
  {
    version: '2.27.0',
    date: '2027-01-02',
    title: 'Last car standing',
    news: [
      {
        icon: '💥',
        text: 'Demolition derby in the stadium! Everybody against everybody, and the last car that still drives wins.',
      },
      { icon: '🎯', text: 'The nose of a car is strong and its side is soft. So hit the others from the side!' },
      { icon: '🦘', text: 'The horn jumps in the stadium. Landing on a roof hurts the most.' },
      { icon: '🔩', text: 'Rusty Nail, Big Dent and their friends fill the arena, so you can play alone as well.' },
      { icon: '👥', text: 'With others: up to eight cars, and you choose whether the computer plays too.' },
    ],
  },
  {
    version: '2.26.7',
    date: '2027-01-02',
    title: 'What shall we play?',
    news: [
      { icon: '🎲', text: 'All games are in one place now: Menu, Games.' },
      { icon: '⚽', text: 'You can play ball in the stadium alone, with and against cars of the computer.' },
      { icon: '🏁', text: 'And every race begins right from the menu.' },
      { icon: '👥', text: 'With others you choose who is asked. Everybody else just goes on driving around.' },
      { icon: '⭕', text: 'A ring in front of the stadium starts a game, too.' },
    ],
  },
  {
    version: '2.26.6',
    date: '2027-01-01',
    title: 'Into the deep',
    news: [
      {
        icon: '🌊',
        text: 'You can drive much further into the sea and the lake. The deeper it is, the slower your car.',
      },
      { icon: '🤿', text: 'Only when the water is over the roof somebody comes to your rescue.' },
      { icon: '🚙', text: 'High cars get further out, and so does a car on stilts from the tuning shop.' },
    ],
  },
  {
    version: '2.26.5',
    date: '2027-01-01',
    title: 'A shop to look at',
    news: [
      {
        icon: '👀',
        text: 'In the tuning shop your car wears every part as soon as you come to it. Nothing has to be opened.',
      },
      { icon: '🖼️', text: 'Small pictures of your own car instead of long texts.' },
      { icon: '📊', text: 'And beside it you see at once what gets better and what gets worse.' },
    ],
  },
  {
    version: '2.26.4',
    date: '2027-01-01',
    title: 'Parts that one sees',
    news: [
      {
        icon: '⚙️',
        text: 'Engines stick out of the bonnet, and each one sounds different. The electric one has a plug.',
      },
      {
        icon: '🛡️',
        text: 'The iron body has plates, rivets and a ram in front. The paper one is held together with sticky tape.',
      },
      { icon: '🫧', text: 'Racing tyres are wide and smooth, and bath soap leaves bubbles.' },
      { icon: '🏁', text: 'A test drive tells you which part you are trying, and what is good and bad about it.' },
      { icon: '🦓', text: 'Stripes stay off the windows, and you see them on the bonnet from inside.' },
    ],
  },
  {
    version: '2.26.3',
    date: '2027-01-01',
    title: 'Jump for the ball',
    news: [
      { icon: '⬆️', text: 'In the stadium your car can jump! Press the horn, and save a goal in the air.' },
      { icon: '🏟️', text: 'The stadium is more than twice as large, so there is room to drive.' },
      { icon: '⚽', text: 'A smaller ball that stays lower, and lower goals.' },
      { icon: '🛡️', text: 'Nothing gets broken on the field any more.' },
    ],
  },
  {
    version: '2.26.2',
    date: '2027-01-01',
    title: 'Dogs and photographers',
    news: [
      { icon: '🐕', text: 'Some people walk their dog. It sits down when they stop.' },
      { icon: '🪑', text: 'Somebody sits on the benches in the parks and towns.' },
      { icon: '📸', text: 'Drive past slowly with a really funny car, and people take a picture of it.' },
    ],
  },
  {
    version: '2.26.1',
    date: '2027-01-01',
    title: 'Somebody with something to do',
    news: [
      {
        icon: '🔶',
        text: 'Cars blink before they turn. And some drivers are in a hurry, while others take their time.',
      },
      { icon: '💬', text: 'People walk in pairs, stop to talk, look into windows and at their phones.' },
      { icon: '🧑‍✈️', text: 'Whoever sits in a car looks like the people outside, with both hands on the wheel.' },
      { icon: '🏟️', text: 'The stadium is lit at night, and the fans jump when their team shoots a goal.' },
    ],
  },
  {
    version: '2.26.0',
    date: '2027-01-01',
    title: 'A city that seems alive',
    news: [
      {
        icon: '🚗',
        text: 'The other cars now drive like yours: they have weight, brake before a bend, lean in it, and keep their distance.',
      },
      {
        icon: '🚶',
        text: 'New people: with knees and elbows, faces, hair and clothes, tall and small, old and young.',
      },
      {
        icon: '👀',
        text: 'They look at you when you drive past. And some of them have an opinion about your driving.',
      },
      { icon: '🅿️', text: 'Nobody walks through a parked car any more. People go around it.' },
    ],
  },
  {
    version: '2.25.0',
    date: '2027-01-01',
    title: 'The tuning shop',
    news: [
      {
        icon: '🔧',
        text: 'A tuning shop in the garage: engines, tyres, spoilers, springs, gears and bodies. Every part has a good and a bad side, so there is no best car.',
      },
      { icon: '🏁', text: 'Try every part on a free test drive before you buy it.' },
      { icon: '🚘', text: 'Every car can become a limousine. Yes, the bus too.' },
      { icon: '🎩', text: 'Stripes, golden rims, light below the car, and a hat on the roof.' },
      {
        icon: '👥',
        text: 'Friends see what you have built. For a race you can agree on cars without tuning.',
      },
    ],
  },
  {
    version: '2.24.0',
    date: '2027-01-01',
    title: 'The Rumble Bowl',
    news: [
      {
        icon: '🏟️',
        text: 'A stadium near Tootopolis, with a ball as large as a car and two goals. Drive in and push.',
      },
      {
        icon: '⚽',
        text: 'Playing together: two teams with the ball. The computer plays too when you are not four.',
      },
      { icon: '🙈', text: 'Hide and seek: who is found helps to seek. Be quiet, but your car will honk now and then.' },
      { icon: '😈', text: 'Tag: whoever is "it" has to touch somebody.' },
    ],
  },
  {
    version: '2.23.0',
    date: '2027-01-01',
    title: 'Loops and paint',
    news: [
      {
        icon: '🛩️',
        text: 'Three planes at the airport: one for stunts, a very fast jet, and a seaplane that lands on water.',
      },
      {
        icon: '🔄',
        text: 'They really fly now: pull up the nose for a loop, dive to get fast. The gear stick or the triggers are the power.',
      },
      { icon: '🎨', text: 'Every plane has a paint gun. Shoot balloons, or make the cars down there colourful.' },
      {
        icon: '👥',
        text: 'Playing together there is a new game: paint in the sky. The first one with ten hits wins.',
      },
    ],
  },
  {
    version: '2.22.5',
    date: '2027-01-01',
    title: 'Wet wheels',
    news: [
      {
        icon: '🌊',
        text: 'You can drive through the water near every shore: at the sea, in the lake and in the pond. Only far out it is deep.',
      },
      {
        icon: '📍',
        text: 'With a game controller the right stick moves the pin on the map. One press more, and the way leads there.',
      },
      {
        icon: '🧭',
        text: 'The red arrows on the road are a choice in the settings now, and off at first. The round map shows the way.',
      },
      { icon: '🔧', text: 'To fix the car you have to be slower than 30 km/h, and it brakes while it is being fixed.' },
      { icon: '⬆️', text: 'White arrows on the Whoosh Ring show that all its lanes go the same way.' },
    ],
  },
  {
    version: '2.22.4',
    date: '2027-01-01',
    title: 'Lights on!',
    news: [
      {
        icon: '🔦',
        text: 'Cars have their lights on in the tunnel by day, and the headlights light up the road in there.',
      },
      { icon: '💥', text: 'After a crash the engine is crumpled as well, and no longer sticks out at the front.' },
      { icon: '🪟', text: 'Splinters stay outside and do not fly through the cabin.' },
      { icon: '🔊', text: 'The sound is back at once after the menu, and the garage opens without waiting.' },
      {
        icon: '🎮',
        text: 'With a controller or a wheel you can look at every car in the garage, also at those you are still saving for.',
      },
    ],
  },
  {
    version: '2.22.3',
    date: '2027-01-01',
    title: 'Take it with you',
    news: [
      {
        icon: '💾',
        text: 'Save your progress to a file, and load it again on a new or another computer. Look at the bottom of the settings.',
      },
    ],
  },
  {
    version: '2.22.2',
    date: '2027-01-01',
    title: 'Over the engine',
    news: [{ icon: '🔥', text: 'Flaming Fred and the muscle car: from inside you see the road over the big engine.' }],
  },
  {
    version: '2.22.1',
    date: '2027-01-01',
    title: 'Places that are used',
    news: [
      { icon: '🏫', text: 'The playground of the school has a court for games, and hopscotch.' },
      { icon: '⛲', text: 'On the square a way leads from the taxi stand around the fountain.' },
      { icon: '🌲', text: 'In the forest, tall and small trees stand in groups.' },
      { icon: '⛰️', text: 'In the mountains one sees the old layers of the rock.' },
    ],
  },
  {
    version: '2.22.0',
    date: '2027-01-01',
    title: 'At the water',
    news: [
      { icon: '🎣', text: 'Somebody goes fishing at Lake Splosh. Follow the path down from Lake Road.' },
      { icon: '⛱️', text: 'A beach with parasols in the south of Honk City.' },
      { icon: '🦆', text: 'The Damp Duck: a bar at the river, with a view of the trains. Come back at night!' },
      { icon: '🪑', text: 'Parasols, chairs and tables do not mind being knocked over. Much.' },
    ],
  },
  {
    version: '2.21.1',
    date: '2027-01-01',
    title: 'Walls with a story',
    news: [
      {
        icon: '🧱',
        text: 'Walls are darker at the foot, have shade under the roof, and some show where the rain runs down.',
      },
      { icon: '🏢', text: 'The towers have proper entrances, with glass doors and plants.' },
      { icon: '🛍️', text: 'Shops at a corner look at both streets.' },
    ],
  },
  {
    version: '2.21.0',
    date: '2027-01-01',
    title: 'Front doors',
    news: [
      { icon: '🏡', text: 'In the villages a worn path leads from every door to the road.' },
      {
        icon: '🔧',
        text: 'The garage and the fire station have a proper driveway. Somebody left the garage in a hurry.',
      },
      { icon: '⬆️', text: 'Arrows and zebras on the streets lead somewhere, and no longer into the grass.' },
    ],
  },
  {
    version: '2.20.2',
    date: '2027-01-01',
    title: 'Clear and tidy',
    news: [
      {
        icon: '📌',
        text: 'The heading of a menu stays in sight: your coins in the garage, the number of a room, and the way back.',
      },
      { icon: '▶️', text: 'In the list of things to do you can go on with the job that you are doing.' },
      { icon: '🧾', text: 'At the end of a job one message says what you earned.' },
      { icon: '📱', text: 'On phones the mirror and the gauges are free from inside, and the map says what to tap.' },
      { icon: '🎨', text: 'The garage shows which paint is on your car.' },
      { icon: '🎛️', text: 'With a wheel and a gear stick, the controls say which of them a button belongs to.' },
      { icon: '🚂', text: 'In the train, red means: brake now!' },
    ],
  },
  {
    version: '2.20.1',
    date: '2027-01-01',
    title: 'That was close!',
    news: [
      { icon: '😮', text: 'Near misses pay coins: pass another car very closely and very fast, without touching it.' },
      { icon: '🔥', text: 'Several in a row count more and more. A crash ends the row.' },
      { icon: '🚗', text: 'There is much more traffic on the highway.' },
    ],
  },
  {
    version: '2.20.0',
    date: '2027-01-01',
    title: 'Whoosh!',
    news: [
      {
        icon: '🛣️',
        text: 'A highway around the whole island, out in the sea! Ten kilometres, four lanes, one direction. Take the new bridge in the south of Honk City.',
      },
      {
        icon: '☄️',
        text: 'Three new cars that are much faster than all others. One of them reaches 300 km/h, if the road is long enough.',
      },
      { icon: '🏁', text: 'A new race: once around everything, as fast as you can.' },
      { icon: '🏆', text: 'Two new goals: 250 km/h and 300 km/h.' },
      { icon: '🛞', text: 'The steering is calmer when you are very fast.' },
    ],
  },
  {
    version: '2.19.0',
    date: '2027-01-01',
    title: 'Circles on the road',
    news: [
      {
        icon: '⭕',
        text: 'Rings fill up while you wait, and burst when they are full. Rolling a bit too far is fine.',
      },
      { icon: '🍕', text: 'The picture of a job is painted on the road, right in its ring.' },
      { icon: '🚨', text: 'In a chase a red circle gets tighter around your car. When it touches you, they have you!' },
      { icon: '👮', text: 'Red marks on the road show where the police come from.' },
    ],
  },
  {
    version: '2.18.1',
    date: '2027-01-01',
    title: 'Through the river',
    news: [
      { icon: '🌊', text: 'You can drive through the river now. Slowly, and with a big splash.' },
      { icon: '🏊', text: 'The lake and the sea are as deep as ever.' },
    ],
  },
  {
    version: '2.18.0',
    date: '2027-01-01',
    title: 'Real police cars',
    news: [
      { icon: '🚓', text: 'Police cars drive like real cars: they brake before a corner, slide, lean and overtake.' },
      { icon: '👮', text: 'They box in a slow car together: one in front, one on each side.' },
      { icon: '🚗', text: 'Cars no longer drive through each other, and at a crossing one lets the other go first.' },
      { icon: '🧦', text: 'The sock thief has learnt to drive as well.' },
    ],
  },
  {
    version: '2.17.3',
    date: '2027-01-01',
    title: 'Who wants to play?',
    news: [
      { icon: '🙋', text: 'Before a game with friends begins, everybody is asked. Say yes, or just drive on.' },
      { icon: '🚓', text: 'Cops and robbers your way: choose the time, the head start, and gentle or strict police.' },
      { icon: '👮', text: 'Up to three extra police cars help to catch the robber.' },
      { icon: '⏯️', text: 'With friends in the room the city goes on while you look into a menu.' },
    ],
  },
  {
    version: '2.17.2',
    date: '2026-12-31',
    title: 'Out of the window',
    news: [
      {
        icon: '👀',
        text: 'From the driver’s seat you now see to the left: no more thick pillars in the way, in any car.',
      },
      { icon: '🎥', text: 'The camera on the bonnet is calm, and it tilts with the car when you jump.' },
      { icon: '⛰️', text: 'After a big jump the car stays on the ground and does not hop from hill to hill.' },
      { icon: '🌳', text: 'Trees fall over when you hit them. That costs a little speed and a small dent.' },
      { icon: '🛞', text: 'In the air the wheels race when you press the gas, and the speedometer shows it.' },
      { icon: '🔦', text: 'Headlights shine where the nose of the car points.' },
    ],
  },
  {
    version: '2.17.1',
    date: '2026-12-31',
    title: 'Drive as fast as you like',
    news: [
      { icon: '👮', text: 'The police only chase you when you ask for it: “Police chase” in the menu.' },
      { icon: '🏹', text: 'The arrows on the road fade in and out quietly.' },
      { icon: '🎮', text: 'Up and down in a menu go to the row above and below.' },
      { icon: '🛣️', text: 'You begin on the right side of the road, and no engine starts out of nowhere.' },
    ],
  },
  {
    version: '2.17.0',
    date: '2026-12-31',
    title: 'Off to a quick start',
    news: [
      { icon: '⏱️', text: 'The game starts a third faster, and small print in the corner tells where the time goes.' },
      { icon: '🏘️', text: 'Fewer jerks when you arrive in a town.' },
      { icon: '📱', text: 'On phones the boxes no longer lie on top of each other, and the map has a way back.' },
      { icon: '🎮', text: 'The plane and the train tell you the right button to get out.' },
    ],
  },
  {
    version: '2.16.0',
    date: '2026-12-31',
    title: 'A clear view',
    news: [
      {
        icon: '🏎️',
        text: 'You see more from every driver’s seat: the gauges, the road, and much more of it in the Rocket.',
      },
      { icon: '🔢', text: 'Your speed is now a number too, between the two dials.' },
      { icon: '🌉', text: 'Nothing stands on the road below the Canyon Bridge any more.' },
      {
        icon: '🗺️',
        text: 'Places on the small map make room for each other, and police cars no longer hide below you.',
      },
      { icon: '🕰️', text: 'The clocks on the towers tell the right time.' },
      { icon: '🏥', text: 'Look through the windows of the hospital and the police station!' },
    ],
  },
  {
    version: '2.15.2',
    date: '2026-12-31',
    title: 'Out of the mountain',
    news: [
      { icon: '⛰️', text: 'Cars no longer fall into the mountain and get stuck there.' },
      { icon: '🏁', text: 'Whoever wins a race and leaves at once has still won.' },
      { icon: '🚌', text: 'Two buses in the same place no longer get stuck in each other.' },
      {
        icon: '🚂',
        text: 'When the computer of a friend is stuck, their car and their train wait for them.',
      },
      { icon: '👥', text: 'A game only starts when whoever wanted it is still there.' },
    ],
  },
  {
    version: '2.15.1',
    date: '2026-12-31',
    title: 'Playing together, more solid',
    news: [
      {
        icon: '🏁',
        text: 'Races with friends are fairer: whoever arrives together shares the place, and nobody loses coins when the winner leaves.',
      },
      { icon: '⏸️', text: 'Nobody can bump into you any more when you have just opened a menu.' },
      {
        icon: '👥',
        text: 'Somebody who leaves the room and comes back, or whose computer is stuck for a moment, does not stop the traffic of the others.',
      },
      { icon: '🔧', text: 'A damaged save keeps more of your progress, and the settings of your wheel.' },
    ],
  },
  {
    version: '2.15.0',
    date: '2026-12-31',
    title: 'Play together!',
    news: [
      {
        icon: '👥',
        text: 'Up to four computers in the same Wi-Fi can share one city. Menu, Play together: one opens a room, the others type its number.',
      },
      {
        icon: '🦝',
        text: 'Cops and robbers: one drives away, all others are the police. Everybody is the robber once.',
      },
      { icon: '🏁', text: 'Race against each other on every course. Everybody starts at the same time.' },
      {
        icon: '🚗',
        text: 'Honk, bump into each other, and wave when a friend drives the train. Coins, cars and jobs stay your own.',
      },
    ],
  },
  {
    version: '2.14.0',
    date: '2026-12-30',
    title: 'All aboard!',
    news: [
      {
        icon: '🚂',
        text: 'A steam train drives around the island. Stop in the ring beside a station, and you are the driver!',
      },
      { icon: '🚉', text: 'Six stations with passengers. Stop exactly on the mark for extra coins.' },
      { icon: '🛤️', text: 'Two new goals, and a big reward for stopping at every station in one round.' },
      { icon: '🚧', text: 'Where the rails cross a road, the barriers close when the train comes.' },
    ],
  },
  {
    version: '2.13.0',
    date: '2026-12-30',
    title: 'Five new cars',
    news: [
      {
        icon: '🚙',
        text: 'Quick Quentin is a family car that is much too fast, and Boxy Boris climbs over everything.',
      },
      { icon: '🚘', text: 'Baron Bling has more chrome than paint, and a little crown on its bonnet.' },
      { icon: '🏎️', text: 'Zippy Zoe loves corners. Lady Lightning is so flat that she looks under other cars.' },
      { icon: '🚦', text: 'Some of them drive around in the city and on the island as well.' },
    ],
  },
  {
    version: '2.12.0',
    date: '2026-12-30',
    title: 'Your own buttons',
    news: [
      { icon: '⌨️', text: 'Every key can be changed: menu, Controls, Change keys.' },
      { icon: '🎮', text: 'The buttons of a game controller can be changed as well.' },
      {
        icon: '☰',
        text: 'The menu is much shorter, with big buttons. View, gears, sound and time of day are in Settings.',
      },
      { icon: '🏎️', text: 'Everything about the steering wheel is in Controls. Other maps are on the map.' },
    ],
  },
  {
    version: '2.11.1',
    date: '2026-12-30',
    title: 'A calm picture',
    news: [
      { icon: '🏙️', text: 'Houses, trees and fields no longer pop up while you drive. They appear softly.' },
      { icon: '🎥', text: 'The camera behind the car moves smoothly beside houses. No more jumping.' },
      {
        icon: '🔺',
        text: 'The arrows on the road are easier on the eyes, and they do not change their mind all the time.',
      },
      { icon: '✨', text: 'No more flickering streets and lawns, also not from the plane.' },
    ],
  },
  {
    version: '2.11.0',
    date: '2026-12-30',
    title: 'Life in the air',
    news: [
      { icon: '🦋', text: 'Butterflies over the meadows, leaves in the wind, and birds that fly up when a car comes.' },
      { icon: '🏝️', text: 'Honk City is a real island now, with headlands, small bays and wide and narrow beaches.' },
      { icon: '🌼', text: 'Meadows have flowers, and grass is no longer the same green everywhere.' },
      {
        icon: '🌫️',
        text: 'Mist lies between the trees early in the morning, and shadows of clouds wander over the land.',
      },
      {
        icon: '🔦',
        text: 'The beams of light that show where to go hang high in the sky. Close by you only see the ring on the road.',
      },
    ],
  },
  {
    version: '2.10.0',
    date: '2026-12-30',
    title: 'Up in the air',
    news: [
      {
        icon: '✈️',
        text: 'There is an airport now: Bumpy Landing, south of Tootopolis. Stop in the ring there, and you are a pilot!',
      },
      { icon: '⬆️', text: 'Gas is up, brake is down, and you steer as in a car. The handbrake makes a roll.' },
      { icon: '💫', text: 'Golden rings in the sky lead you once around the whole island. Every one of them pays.' },
      { icon: '🚗', text: 'Land wherever it is flat and press “back to the road”: your car is right there.' },
    ],
  },
  {
    version: '2.9.0',
    date: '2026-12-30',
    title: 'Nothing in your way',
    news: [
      {
        icon: '🌵',
        text: 'Trees, stones, cacti and fences do not stop you any more: they fly away! Later they grow back.',
      },
      { icon: '⛰️', text: 'Every car can drive up every steep hill, not only Big Stomper.' },
      { icon: '👮', text: 'The police surround a slow car and hold it together. Do not let them get in front of you!' },
      { icon: '⬆️', text: 'The arrows on the road lie still, also when you do not follow them.' },
    ],
  },
  {
    version: '2.8.0',
    date: '2026-12-30',
    title: 'Look at that sky',
    news: [
      {
        icon: '⬆️',
        text: 'The arrows now lie on the road. They show the lane, the next corner, and where to turn around.',
      },
      {
        icon: '⭕',
        text: 'Rings lie on the road too, with a thin beam of light above them. You can see it over the houses.',
      },
      {
        icon: '👮',
        text: 'The police do not bounce off any more. If they stay at your bumper, they stop you! And they can jump.',
      },
      {
        icon: '🚤',
        text: 'Driving into the water is no way out any more: the police have a boat. The siren is softer.',
      },
      {
        icon: '⛰️',
        text: 'Big Stomper and other cars for rough ground climb steep mountains. No hill throws a car back any more.',
      },
      { icon: '🪞', text: 'The mirror in the car is as smooth as the rest of the picture.' },
    ],
  },
  {
    version: '2.7.0',
    date: '2026-12-30',
    title: 'Catch me if you can',
    news: [
      {
        icon: '🚨',
        text: 'A police chase whenever you like: “Police chase” in the menu. Choose from 1 to 15 minutes.',
      },
      { icon: '🏆', text: 'Get away until the time is up and you win coins. The longer the chase, the more.' },
      { icon: '🚓', text: 'They never give up, and up to three cars come. Shake them all off for a moment of rest.' },
      { icon: '🚔', text: 'Three new goals for people who cannot be caught.' },
    ],
  },
  {
    version: '2.6.0',
    date: '2026-12-29',
    title: 'Twelve new cars',
    news: [
      {
        icon: '🚗',
        text: 'Twelve new cars in the garage, from a wooden estate car to a racing car that goes 190 km/h.',
      },
      { icon: '🚒', text: 'Among them: a fire engine, a school bus, a taxi, a camper and a very long limousine.' },
      { icon: '🌭', text: 'And a sausage. And a duck.' },
      { icon: '🖼️', text: 'The garage shows a picture of every car, in the colour that you chose for it.' },
      { icon: '🔑', text: 'Three new goals for people who collect cars.' },
      { icon: '🚙', text: 'Some of the new cars drive around in the city as well.' },
    ],
  },
  {
    version: '2.5.0',
    date: '2026-12-29',
    title: 'Put a pin on it',
    news: [
      {
        icon: '📍',
        text: 'Click anywhere on the map to put a pin there. The arrow, the red line and the round map lead to it.',
      },
      {
        icon: '🗺️',
        text: 'Open the map while you drive: M, a click on the round map, or up on the cross of a controller. For a wheel, choose a button in “Steering wheel”.',
      },
      { icon: '🎮', text: 'The little cross of a steering wheel moves through all menus. Hold it to go on and on.' },
      { icon: '⚡', text: 'Click on a place that you have found to jump there, also in the middle of a job.' },
      {
        icon: '📱',
        text: 'With fingers on a screen the gears always change by themselves, so you can drive backwards.',
      },
      {
        icon: '💾',
        text: 'A new file of a village cannot break the one you had. If it does not work, the old one is back.',
      },
      { icon: '🔄', text: '“Try again” when the game gets lost on its way to you.' },
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-29',
    title: 'Other maps',
    news: [
      {
        icon: '🌍',
        text: 'The game can open maps of real villages, with their real streets. Look for “Maps” in the menu.',
      },
      { icon: '🏫', text: 'School, church and shops stand where they really are. The houses are invented.' },
      { icon: '⭐', text: 'Each map has its own stars, places and races. Your coins and cars come along.' },
      { icon: '📂', text: 'A map is a file that somebody makes for you. It stays on your computer.' },
      { icon: '⛰️', text: 'The mountains on the horizon have lost their dotted line.' },
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-29',
    title: 'Off the road',
    news: [
      { icon: '🎮', text: 'Game controllers steer softly, and half a trigger is half the gas.' },
      { icon: '🔤', text: 'The menu shows what each button of your controller does, with its real name.' },
      { icon: '📳', text: 'Controllers shake in a crash. You can switch that off in the menu.' },
      { icon: '🕹️', text: 'Move through the menus with the left stick, and look up and down with the right one.' },
      { icon: '🎁', text: 'And there are some surprises out there. We will not say more.' },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-29',
    title: 'Look around!',
    news: [
      { icon: '👀', text: 'Look around the car or inside it: J, L and K, the mouse, or buttons on your wheel.' },
      { icon: '🎮', text: 'Change a single button of your wheel without doing the whole setup again.' },
      { icon: '🚗', text: 'Change your car, paint and horn from the menu. New cars cost coins, and they stay yours.' },
      { icon: '⚙️', text: 'Too many gears without the clutch break the gearbox. Listen for the crunch!' },
      { icon: '🚓', text: 'The police drive like people: they push, fall back, overtake, and miss a bend.' },
      { icon: '🤸', text: 'People leap out of the way, shake their heads and walk on.' },
      { icon: '🌊', text: 'A calmer sea, and the game waits when another window comes in front.' },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-29',
    title: 'Smooth as butter',
    news: [
      { icon: '🧈', text: 'The car glides evenly now. Before, it moved in tiny jumps, on fast screens most of all.' },
      { icon: '🥁', text: 'Pictures come in an even rhythm that fits your screen and your computer.' },
      {
        icon: '📈',
        text: 'Show the frame rate in the menu: now, average, lowest, and the name of your graphics card.',
      },
    ],
  },
  {
    version: '2.0.2',
    date: '2026-12-29',
    title: 'Every brake pedal counts',
    news: [
      {
        icon: '🔴',
        text: 'Setting up a steering wheel no longer gets stuck at the brake when both pedals share a slider.',
      },
      { icon: '🦶', text: 'Pedals are learnt more carefully, also when you stamp on them.' },
    ],
  },
  {
    version: '2.0.1',
    date: '2026-12-29',
    title: 'No job gets lost',
    news: [
      { icon: '🍕', text: '“Show me” in the list of things to do asks before it stops your job.' },
      { icon: '🚓', text: 'In a police chase the map tells you how to get rid of them, so that you can jump again.' },
      { icon: '📯', text: 'Phones and tablets have a horn, and buttons that fit on small screens.' },
      { icon: '💾', text: 'Your progress is safer, and the game tells you when a browser cannot keep it.' },
      { icon: '⌨️', text: 'The Tab key goes through the menus in both directions, and to the links.' },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-29',
    title: 'The big island',
    news: [
      { icon: '🌉', text: 'Three bridges lead out of Honk City, to an island twenty times as big!' },
      { icon: '🏔️', text: 'Climb hairpins up to the snow, race through a tunnel, a forest, a desert and a canyon.' },
      { icon: '🏙️', text: 'Visit Tootopolis and its towers, old Crumbleton behind its wall, and five villages.' },
      { icon: '🗺️', text: 'Find 14 places. Open the map in the menu and jump to any place you have found.' },
      { icon: '🥾', text: 'New jobs: bring parcels far away, carry eggs, and save hikers who got lost.' },
      { icon: '🏁', text: 'Four new races, 20 more stars and 10 more goals.' },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-29',
    title: 'Good night, Honk City',
    news: [
      {
        icon: '🌅',
        text: 'Day and night! Watch the sun rise pink, set golden, and hand over to the moon and the stars.',
      },
      { icon: '🏙️', text: 'In the evening the windows light up one by one, and so do street lamps, shops and signs.' },
      { icon: '🔦', text: 'All cars have headlights now, and police lights paint the whole street blue and red.' },
      { icon: '🦗', text: 'Listen at night: crickets! And look for fireflies in the parks.' },
      { icon: '🕰️', text: 'Do you like one time best? Stop the clock in the menu, at “Time of day”.' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-28',
    title: 'Golden afternoon',
    news: [
      { icon: '🌇', text: 'Warm sun, long shadows, soft haze and real clouds over the whole island.' },
      { icon: '🚗', text: 'Look through the car windows: somebody is driving! New lamps, wheels and shiny bits too.' },
      { icon: '🌿', text: 'Grass and leaves that move in the wind, gardens with flowers, and waves on the beach.' },
      { icon: '🪟', text: 'Peek into the shops and houses. There are rooms behind the windows now.' },
      { icon: '🛣️', text: 'Roads with cracks, patches and arrows, and nicer benches, lamps and hydrants.' },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-28',
    title: 'Crash, bang, vroom',
    news: [
      { icon: '💥', text: 'Cars fall apart! Doors swing, bumpers drag along the road, and a wheel may roll away.' },
      { icon: '🎈', text: 'From inside too: cracked glass, a wobbly mirror, warning lights and an airbag.' },
      { icon: '🔧', text: 'Press the repair button and watch all the pieces fly back.' },
      { icon: '🚙', text: 'The cars you bump into get dents as well. Sorry!' },
      { icon: '🔊', text: 'New engines: every car has its own voice, and a hurt one coughs.' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-28',
    title: 'Fresh news',
    news: [
      { icon: '🎁', text: 'This screen! After every update it tells you what is new.' },
      { icon: '🚕', text: 'The first stop of a job now pays for the whole way. Taxi drivers cheer!' },
      { icon: '🕹️', text: 'Every gear change counts, on fast screens too, and the wheel learns left and right better.' },
      { icon: '🔊', text: 'Change the sound in the menu with the keys or the wheel. The garage is quiet now.' },
      { icon: '🔧', text: 'Many small repairs: a finished job stays finished, and stars are saved at once.' },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-28',
    title: 'Police, crashes and many more jobs',
    news: [
      { icon: '🚓', text: 'New jobs: school bus, ambulance, fire brigade, ducks, the sock thief and three races.' },
      { icon: '🚨', text: 'Drive too fast in town and the police come. Can you get away?' },
      { icon: '🔧', text: 'Crashes leave dents. One button makes the car as good as new.' },
      { icon: '🎳', text: 'Giant bowling pins at the beach.' },
      { icon: '🔊', text: 'Real sounds: engines, horns, the sea, even seagulls.' },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-28',
    title: 'Take a seat',
    news: [
      { icon: '🪑', text: 'Drive from inside the car, with a mirror and gauges that work.' },
      { icon: '🚗', text: 'A little car shows how far the game has loaded.' },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-28',
    title: 'A prettier city',
    news: [
      { icon: '🏠', text: 'Houses with bricks, balconies, shop windows and tiled roofs.' },
      { icon: '✨', text: 'Rounder, shinier cars.' },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-28',
    title: 'Honk City opens',
    news: [
      { icon: '🍕', text: 'Deliver pizza and drive a taxi.' },
      { icon: '🎮', text: 'Works with a steering wheel, pedals and a separate gear stick.' },
      { icon: '🛫', text: 'Ramps, hidden stars and five cars.' },
    ],
  },
];
export const VERSION = RELEASES[0].version;

/** What came after the version somebody saw last. Saves from before there were versions only get the newest. */
export function releasesSince(seen: string): Release[] {
  const at = RELEASES.findIndex((r) => r.version === seen);
  return at < 0 ? [RELEASES[0]] : RELEASES.slice(0, at);
}
