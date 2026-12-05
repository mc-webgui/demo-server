import { clientStore } from '@webgui/client';

/**
 * The pages' strings in English and Russian. The language is the one the player set in the
 * game (`client.language`), not the operating system's: Russian for `ru_*`, English otherwise.
 */
const en = {
  'step.of': 'Step {n} of {total}',
  'journey.complete': 'Journey complete',
  'journey.again': 'Talk to Marlow at the gate to go again.',
  'games.village': 'Play Sheepdog Trials with others at the trial ground by the forge.',
  'games.neon': 'Play Neon Hockey or Neon Drift with others at the arcades on the square.',
  'games.orbit': 'Play Orbit Trails with others in the rec room.',
  'station.games-village': 'Trial ground',
  'station.games-neon': 'Arcade',
  'station.games-orbit': 'Rec room',
  'step.complete': 'Step complete',
  'journey.complete.banner': 'Journey complete!',
  'coins.plus': '+{n} coins',
  reconnecting: 'Reconnecting to the server…',
  metres: '{name} · {n} m',

  'goal.guide': 'Talk to Marlow the guide at the gate',
  'goal.board': 'Sign the notice board in the square',
  'goal.market': 'Buy a spyglass from Tilda at the market',
  'goal.workshop': 'Show the spyglass to Brann the smith',
  'goal.observatory': 'Climb to the observatory',
  'goal.cliff': 'Take the leap from the cliff',
  'goal.rift': 'Step through the rift past the cliff',
  'goal.fixer': 'Find Juno at the noodle bar',
  'goal.exchange': 'Change your coins at the kiosk',
  'goal.hack': 'Crack the lift gate with the decryptor',
  'goal.elevator': 'Step into the lift',
  'goal.iris': 'Meet Iris in the station hub',
  'goal.transmit': 'Send a message home from the deck',
  'goal.cryo': 'Lie down in the open cryo pod',
  'station.rift': 'Rift',
  'station.fixer': 'Noodle bar',
  'station.exchange': 'Exchange',
  'station.hack': 'Lift gate',
  'station.elevator': 'Lift',
  'station.iris': 'Hub',
  'station.transmit': 'Observation deck',
  'station.cryo': 'Cryo bay',
  'credits.plus': '+{n} credits',
  'feed.rift': '{name} fell through the rift',
  'feed.fixer': '{name} took a job from Juno',
  'feed.exchanged': '{name} changed {coins} coins for {credits} credits',
  'feed.bought.cr': '{name} bought {ware} for {price} credits',
  'feed.hacked': '{name} cracked the lift gate',
  'feed.ascended': '{name} rode the lift to orbit',
  'feed.iris': '{name} met Iris',
  'feed.transmitted': '{name} sent a message home',
  'feed.home': '{name} woke up in Brightwater',
  'error.credits': '{ware} costs {price} credits; you have {coins}.',
  'error.not-here': 'That is not sold here.',
  'error.exchange-first': 'Change your coins first.',
  'error.no-coins': 'You have no coins to change.',
  'error.not-yet': 'Not yet: one thing at a time.',
  'error.hack': 'The circuit is not closed.',
  'error.decryptor': 'You need a decryptor in your pocket.',
  'ware.decryptor': 'Decryptor',
  'ware.noodles': 'Noodles',
  'ware.volt': 'Volt',
  'ware.glowstick': 'Glowstick',
  'cine.boot.1': '> link lost . . . . . . . . . retrying',
  'cine.boot.2': '> webgui://neon.district',
  'cine.boot.3': '> handshake . . . . . . . . . ok',
  'cine.boot.4': '> render: 23:14 · rain · 9 °C',
  'cine.boot.5': '> welcome, stranger',
  'cine.neon.name': 'NEON DISTRICT',
  'cine.neon.sub': 'Act II · the city that never logs off',
  'cine.lift.capsule': 'SPIRE LIFT · CAPSULE 07',
  'cine.lift.alt': 'Altitude',
  'cine.lift.speed': 'Speed',
  'cine.lift.pressure': 'Outside',
  'cine.lift.ground': 'On the pad',
  'cine.lift.go': 'Liftoff',
  'cine.lift.troposphere': 'Troposphere',
  'cine.lift.stratosphere': 'Stratosphere',
  'cine.lift.karman': 'Kármán line',
  'cine.lift.leo': 'Low orbit',
  'cine.lift.geo': 'Geostationary orbit',
  'cine.orbit.name': 'HALCYON',
  'cine.orbit.sub': 'Act III · geostationary orbit · 35 786 km',
  'cine.cryo.engaged': 'Cryosleep engaged',
  'cine.cryo.years': 'Course: home',
  'cine.home.name': 'Brightwater',
  'cine.home.sub': 'You are home. Was it all a dream?',
  'credits.icon': 'Credits',
  'goal.finale': 'Come back to the square',

  'station.guide': 'Gate',
  'station.board': 'Notice board',
  'station.market': 'Market',
  'station.workshop': 'Forge',
  'station.observatory': 'Observatory',
  'station.cliff': 'Cliff',
  'station.finale': 'Square',

  'feed.first': '{name} arrived for the first time',
  'feed.back': '{name} is back',
  'feed.started': '{name} set off on the journey',
  'feed.again': '{name} set off on the journey again',
  'feed.signed': '{name} signed the notice board',
  'feed.bought': '{name} bought {ware} for {price}',
  'feed.showed': '{name} showed Brann a spyglass',
  'feed.observatory': '{name} reached the observatory',
  'feed.leap': '{name} took the leap',
  'feed.finished': '{name} finished the journey in {time}',
  'feed.arcade-won': '{name} won a match of {game}, {score}',
  'feed.arcade-won-bare': '{name} won a match of {game}',
  'arcade.sheep': 'Sheepdog Trials',
  'arcade.hockey': 'Neon Hockey',
  'arcade.trails': 'Orbit Trails',
  'arcade.race': 'Neon Drift',

  'error.note-wait': 'One note every 20 seconds, please.',
  'error.coins': '{ware} costs {price} coins; you have {coins}.',
  'error.hand': 'Brann wants to see the spyglass in your hand.',

  'ware.spyglass': 'Spyglass',
  'ware.bread': 'Bread',
  'ware.lantern': 'Lantern',
  'ware.map': 'Map',
  'ware.rocket': 'Firework rocket',

  'ago.now': 'just now',
  'ago.min': '{n} min ago',
  'ago.h': '{n} h ago',
  'ago.d': '{n} d ago',

  'guide.role': 'Guide',
  'guide.start': 'Welcome to Brightwater, traveller. Everything you are about to see here is a web page: this conversation, the board in the square, the market stall, even the screen you will see when you die. Fancy a walk?',
  'guide.start.go': 'Show me around.',
  'guide.start.how': 'Web pages? In Minecraft?',
  'guide.start.later': 'Maybe later.',
  'guide.how': 'The WebGUI mod draws real web pages in the game. A plugin on this server opens them, and the pages talk to a web backend over a WebSocket. That is how I know who you are, and how everyone sees the same board.',
  'guide.route': 'Sign the notice board in the square, buy a spyglass at the market, show it to the smith, climb to the observatory, take the leap from the cliff and come back to the square. The arrow at the top of your screen points the way, and F6 opens the main menu.',
  'guide.route.go': "Let's go.",
  'guide.next': 'Still on the road, I see. Next: {goal}. Follow the arrow.',
  'guide.next.ok': 'On my way.',
  'guide.done': 'You made it all the way round in {time}. Your name is on the board in the square now. Want to go again?',
  'guide.done.again': 'Once more, from the start.',
  goodbye: 'Goodbye.',

  'board.title': 'Brightwater notice board',
  'board.live': 'Live from the server',
  'board.connecting': 'Connecting…',
  'board.sign': 'Sign the board',
  'board.road': 'On the road now',
  'board.latest': 'Latest',
  'board.empty': 'No notes yet. Be the first to sign.',
  'board.from-orbit': 'From orbit',

  'sign.title': 'Sign the notice board',
  'sign.hint': 'Everyone on the server sees it at once: it goes to the backend over a WebSocket and back to every page.',
  'sign.placeholder': 'Hello from…',
  'sign.cancel': 'Cancel',
  'sign.post': 'Pin it',

  'market.role': 'Merchant',
  'market.hello': 'Fresh from the river barges! Prices move with demand here: when someone on the server buys, the price goes up for everyone, and it cools down again with time.',
  'market.purse': 'Your purse',
  'market.prices': 'Prices today',
  'market.prices.hint': 'They go up with every sale, for everyone.',
  'market.buy': 'Buy {what} for {price}',
  'market.short': ' (not enough)',

  'smith.role': 'Smith',
  'smith.hand': 'In your hand',
  'smith.nothing': 'Nothing',
  'smith.hand.hint': 'The page reads this from the game as you scroll the hotbar. Brann still asks the server to check: a page can be fooled, the server cannot.',
  'smith.ask': 'Tilda sent you? Then you have a spyglass for me. Hold it in your hand and let me see it.',
  'smith.ask.show': 'Here, have a look.',
  'smith.ask.later': 'I will come back.',
  'smith.thanks': 'Fine glass, true lens. You will want it up at the observatory on the peak: from there you can see the whole island, and everyone on it.',
  'smith.thanks.ok': 'To the peak, then.',
  'smith.idle': 'Hammer, anvil, fire. That is all a smith needs. Come back when you have work for me.',
  'smith.wrong': 'That is not a spyglass, friend. Hold the spyglass in your hand, then show me.',
  'smith.wrong.again': 'Try again.',

  'gate.title': 'Brightwater',
  'gate.hello': 'Welcome, {name}',
  'gate.sub': 'a village made of web pages',
  'gate.online': '{n} on the road now',

  'fame.title': 'Hall of fame',
  'fame.sub': 'Everyone who walked the whole way, fastest first',
  'fame.empty': 'Nobody has finished yet. The first name here could be yours.',
  'fame.finished': '{n} finished',
  'fame.online': '{n} online',

  'map.title': 'Brightwater island',
  'map.live': 'Everyone on the server, live',
  'map.you': 'you',

  'leap.title': 'Into the rift',
  'leap.sub': 'Step off the edge: the tear in the sky is the way on',
  'leap.other': 'Mind the edge',

  'death.title': 'You died!',
  'death.leap': 'You took the leap',
  'death.leap.sub': 'That was the step. The square is waiting for you.',
  'death.score': 'Journey: step {n} of {total} · {coins} coins',
  'death.respawn': 'Respawn',
  'death.deaths': 'Deaths on this journey: {n}',

  'hud.hint': 'main menu',
  'menu.main': 'Main menu',
  'menu.main.sub': 'Brightwater · a WebGUI demo server',
  'menu.title': 'Your journey',
  'menu.coins': 'Coins',
  'menu.time': 'Time on the road',
  'menu.deaths': 'Deaths',
  'menu.done': 'done',
  'menu.now': 'now',
  'menu.about': 'About this server',
  'menu.about.text': 'Every window here is a web page drawn by the WebGUI mod: the plugin opens them, a web backend feeds them over a WebSocket, and the pages read the game through the WebGUI client library. F6 opens this menu at any time.',
  'menu.close': 'Close',
  'menu.restart': 'Start over',
  'menu.restart.sure': 'Sure? Again',
  'menu.restart.note': 'Stuck? Back to the gate.',
  'menu.restart.warn': 'Your progress and coins reset.',
  'menu.links': 'webgui.space · modrinth.com/mod/webgui',
};

type Key = keyof typeof en;

const ru: Record<Key, string> = {
  'step.of': 'Шаг {n} из {total}',
  'journey.complete': 'Путешествие пройдено',
  'journey.again': 'Поговорите с Марлоу у ворот, чтобы пройти ещё раз.',
  'games.village': 'Сыграйте с другими в «Пастушьи состязания» на поле у кузницы.',
  'games.neon': 'Сыграйте с другими в «Неоновый хоккей» или «Неоновый дрифт» в аркадах на площади.',
  'games.orbit': 'Сыграйте с другими в «Орбитальные следы» в комнате отдыха.',
  'station.games-village': 'Поле для состязаний',
  'station.games-neon': 'Аркада',
  'station.games-orbit': 'Комната отдыха',
  'step.complete': 'Шаг пройден',
  'journey.complete.banner': 'Путешествие пройдено!',
  'coins.plus': 'Монеты: +{n}',
  reconnecting: 'Переподключаемся к серверу…',
  metres: '{name} · {n} м',

  'goal.guide': 'Поговорите с проводником Марлоу у ворот',
  'goal.board': 'Оставьте запись на доске объявлений на площади',
  'goal.market': 'Купите подзорную трубу у Тильды на рынке',
  'goal.workshop': 'Покажите подзорную трубу кузнецу Бранну',
  'goal.observatory': 'Поднимитесь в обсерваторию',
  'goal.cliff': 'Прыгните с обрыва',
  'goal.rift': 'Шагните в разлом за обрывом',
  'goal.fixer': 'Найдите Джуно в лапшичной',
  'goal.exchange': 'Обменяйте монеты в киоске',
  'goal.hack': 'Взломайте шлюз лифта дешифратором',
  'goal.elevator': 'Войдите в лифт',
  'goal.iris': 'Встретьтесь с Ирис в центре станции',
  'goal.transmit': 'Отправьте весточку домой с палубы',
  'goal.cryo': 'Лягте в открытую криокапсулу',
  'station.rift': 'Разлом',
  'station.fixer': 'Лапшичная',
  'station.exchange': 'Обменник',
  'station.hack': 'Шлюз лифта',
  'station.elevator': 'Лифт',
  'station.iris': 'Центр',
  'station.transmit': 'Смотровая палуба',
  'station.cryo': 'Криоотсек',
  'credits.plus': '+{n} кредитов',
  'feed.rift': '{name}: сквозь разлом',
  'feed.fixer': '{name}: работа от Джуно',
  'feed.exchanged': '{name}: обмен {coins} монет на {credits} кредитов',
  'feed.bought.cr': '{name}: покупка «{ware}» за {price} кредитов',
  'feed.hacked': '{name}: шлюз лифта взломан',
  'feed.ascended': '{name}: подъём на орбиту',
  'feed.iris': '{name}: знакомство с Ирис',
  'feed.transmitted': '{name}: весточка домой',
  'feed.home': '{name}: пробуждение в Брайтуотере',
  'error.credits': '«{ware}» стоит {price} кредитов, у вас {coins}.',
  'error.not-here': 'Здесь такое не продают.',
  'error.exchange-first': 'Сначала обменяйте монеты.',
  'error.no-coins': 'Нечего обменивать: монет нет.',
  'error.not-yet': 'Не сейчас: всему своё время.',
  'error.hack': 'Цепь не замкнута.',
  'error.decryptor': 'Нужен дешифратор в кармане.',
  'ware.decryptor': 'Дешифратор',
  'ware.noodles': 'Лапша',
  'ware.volt': 'Вольт',
  'ware.glowstick': 'Светопалочка',
  'cine.boot.1': '> связь потеряна . . . . . . . . повтор',
  'cine.boot.2': '> webgui://neon.district',
  'cine.boot.3': '> рукопожатие . . . . . . . . . ок',
  'cine.boot.4': '> рендер: 23:14 · дождь · 9 °C',
  'cine.boot.5': '> добро пожаловать, чужак',
  'cine.neon.name': 'НЕОНОВЫЙ РАЙОН',
  'cine.neon.sub': 'Акт II · город, который никогда не выходит из сети',
  'cine.lift.capsule': 'ЛИФТ ШПИЛЯ · КАПСУЛА 07',
  'cine.lift.alt': 'Высота',
  'cine.lift.speed': 'Скорость',
  'cine.lift.pressure': 'За бортом',
  'cine.lift.ground': 'На платформе',
  'cine.lift.go': 'Пуск',
  'cine.lift.troposphere': 'Тропосфера',
  'cine.lift.stratosphere': 'Стратосфера',
  'cine.lift.karman': 'Линия Кармана',
  'cine.lift.leo': 'Низкая орбита',
  'cine.lift.geo': 'Геостационарная орбита',
  'cine.orbit.name': 'ХАЛСИОН',
  'cine.orbit.sub': 'Акт III · геостационарная орбита · 35 786 км',
  'cine.cryo.engaged': 'Криосон',
  'cine.cryo.years': 'Курс: домой',
  'cine.home.name': 'Брайтуотер',
  'cine.home.sub': 'Вы дома. Неужели всё это был сон?',
  'credits.icon': 'Кредиты',
  'goal.finale': 'Вернитесь на площадь',

  'station.guide': 'Ворота',
  'station.board': 'Доска объявлений',
  'station.market': 'Рынок',
  'station.workshop': 'Кузница',
  'station.observatory': 'Обсерватория',
  'station.cliff': 'Обрыв',
  'station.finale': 'Площадь',

  'feed.first': '{name} впервые в деревне',
  'feed.back': '{name} снова здесь',
  'feed.started': '{name} отправляется в путь',
  'feed.again': '{name} снова отправляется в путь',
  'feed.signed': '{name}: новая запись на доске',
  'feed.bought': '{name}: покупка «{ware}» за {price}',
  'feed.showed': '{name} показывает Бранну подзорную трубу',
  'feed.observatory': '{name} в обсерватории',
  'feed.leap': '{name} прыгает с обрыва',
  'feed.finished': '{name} проходит путешествие за {time}',
  'feed.arcade-won': '{name}: победа в игре «{game}», {score}',
  'feed.arcade-won-bare': '{name}: победа в игре «{game}»',
  'arcade.sheep': 'Пастушьи состязания',
  'arcade.hockey': 'Неоновый хоккей',
  'arcade.trails': 'Орбитальные следы',
  'arcade.race': 'Неоновый дрифт',

  'error.note-wait': 'Не чаще одной записи в 20 секунд.',
  'error.coins': 'Цена «{ware}» — {price}, а у вас {coins}.',
  'error.hand': 'Бранн хочет увидеть подзорную трубу у вас в руке.',

  'ware.spyglass': 'Подзорная труба',
  'ware.bread': 'Хлеб',
  'ware.lantern': 'Фонарь',
  'ware.map': 'Карта',
  'ware.rocket': 'Фейерверк',

  'ago.now': 'только что',
  'ago.min': '{n} мин назад',
  'ago.h': '{n} ч назад',
  'ago.d': '{n} дн назад',

  'guide.role': 'Проводник',
  'guide.start': 'Добро пожаловать в Брайтуотер, путник. Всё, что вы здесь увидите, — веб-страницы: этот разговор, доска на площади, прилавок на рынке и даже экран, который вы увидите, когда умрёте. Прогуляемся?',
  'guide.start.go': 'Покажи, что тут есть.',
  'guide.start.how': 'Веб-страницы? В Minecraft?',
  'guide.start.later': 'Может, позже.',
  'guide.how': 'Мод WebGUI рисует в игре настоящие веб-страницы. Плагин на сервере их открывает, а страницы общаются с веб-бэкендом через WebSocket. Так я знаю, кто вы, и так все видят одну и ту же доску.',
  'guide.route': 'Оставьте запись на доске на площади, купите подзорную трубу на рынке, покажите её кузнецу, поднимитесь в обсерваторию, прыгните с обрыва и вернитесь на площадь. Стрелка вверху экрана покажет дорогу, а F6 откроет главное меню.',
  'guide.route.go': 'Идём.',
  'guide.next': 'Вижу, вы ещё в пути. Дальше: {goal}. Следуйте за стрелкой.',
  'guide.next.ok': 'Уже иду.',
  'guide.done': 'Вы прошли весь путь за {time}. Ваше имя теперь на доске на площади. Хотите ещё раз?',
  'guide.done.again': 'Ещё раз, с начала.',
  goodbye: 'До встречи.',

  'board.title': 'Доска объявлений Брайтуотера',
  'board.live': 'В прямом эфире с сервера',
  'board.connecting': 'Подключаемся…',
  'board.sign': 'Оставить запись',
  'board.road': 'Сейчас в пути',
  'board.latest': 'Последнее',
  'board.empty': 'Записей пока нет. Будьте первым.',
  'board.from-orbit': 'С орбиты',

  'sign.title': 'Запись на доске',
  'sign.hint': 'Её сразу увидят все на сервере: она уходит на бэкенд через WebSocket и возвращается на каждую страницу.',
  'sign.placeholder': 'Привет от…',
  'sign.cancel': 'Отмена',
  'sign.post': 'Приколоть',

  'market.role': 'Торговка',
  'market.hello': 'Свежее, прямо с речных барж! Цены здесь зависят от спроса: когда кто-то на сервере покупает, цена растёт для всех, а со временем снова падает.',
  'market.purse': 'Ваш кошелёк',
  'market.prices': 'Цены сегодня',
  'market.prices.hint': 'Растут с каждой продажей, для всех.',
  'market.buy': 'Купить «{what}» за {price}',
  'market.short': ' (не хватает)',

  'smith.role': 'Кузнец',
  'smith.hand': 'В руке',
  'smith.nothing': 'Ничего',
  'smith.hand.hint': 'Страница берёт это из игры, пока вы листаете хотбар. Но Бранн всё равно просит сервер проверить: страницу можно обмануть, сервер нельзя.',
  'smith.ask': 'Тильда прислала? Значит, у вас для меня подзорная труба. Возьмите её в руку и покажите.',
  'smith.ask.show': 'Вот, смотри.',
  'smith.ask.later': 'Я вернусь.',
  'smith.thanks': 'Хорошее стекло, ровная линза. Она пригодится вам в обсерватории на вершине: оттуда виден весь остров и все, кто на нём.',
  'smith.thanks.ok': 'Тогда на вершину.',
  'smith.idle': 'Молот, наковальня, огонь. Больше кузнецу ничего не нужно. Приходите, когда будет работа.',
  'smith.wrong': 'Это не подзорная труба, друг. Возьмите трубу в руку и покажите ещё раз.',
  'smith.wrong.again': 'Ещё раз.',

  'gate.title': 'Брайтуотер',
  'gate.hello': 'Добро пожаловать, {name}',
  'gate.sub': 'деревня из веб-страниц',
  'gate.online': 'Сейчас в пути: {n}',

  'fame.title': 'Зал славы',
  'fame.sub': 'Все, кто прошёл весь путь, самые быстрые сверху',
  'fame.empty': 'Пока никто не дошёл до конца. Первым здесь может быть ваше имя.',
  'fame.finished': 'Прошли: {n}',
  'fame.online': 'Онлайн: {n}',

  'map.title': 'Остров Брайтуотер',
  'map.live': 'Все игроки сервера, в реальном времени',
  'map.you': 'вы',

  'leap.title': 'В разлом',
  'leap.sub': 'Шагните с края: разрыв в небе — путь дальше',
  'leap.other': 'Осторожно, обрыв',

  'death.title': 'Вы умерли!',
  'death.leap': 'Вы прыгнули с обрыва',
  'death.leap.sub': 'Это и был шаг. Площадь ждёт вас.',
  'death.score': 'Путешествие: шаг {n} из {total} · монет: {coins}',
  'death.respawn': 'Возродиться',
  'death.deaths': 'Смертей за путешествие: {n}',

  'hud.hint': 'главное меню',
  'menu.main': 'Главное меню',
  'menu.main.sub': 'Брайтуотер · демо-сервер WebGUI',
  'menu.title': 'Ваше путешествие',
  'menu.coins': 'Монеты',
  'menu.time': 'В пути',
  'menu.deaths': 'Смерти',
  'menu.done': 'готово',
  'menu.now': 'сейчас',
  'menu.about': 'Об этом сервере',
  'menu.about.text': 'Каждое окно здесь — веб-страница, которую рисует мод WebGUI: плагин их открывает, веб-бэкенд передаёт им данные через WebSocket, а страницы читают игру через клиентскую библиотеку WebGUI. F6 открывает это меню в любой момент.',
  'menu.close': 'Закрыть',
  'menu.restart': 'Начать заново',
  'menu.restart.sure': 'Точно? Ещё раз',
  'menu.restart.note': 'Застряли? Вернём к воротам.',
  'menu.restart.warn': 'Прогресс и монеты сбросятся.',
  'menu.links': 'webgui.space · modrinth.com/mod/webgui',
};

export type Lang = 'en' | 'ru';

const toLang = (code: string): Lang => (code.toLowerCase().startsWith('ru') ? 'ru' : 'en');

// Where the language comes from: the game itself on pages it opens (it sends the client's data
// once the page has loaded), and the backend for every page, world screens included, as the
// game server knows each player's language too. A page opened outside the game, such as a big
// screen shown on the docs, says it in its address.
const asked = new URLSearchParams(location.search).get('lang');
let told: Lang | null = asked ? toLang(asked) : null;
const listeners = new Set<() => void>();

/** The game's language as the player set it; English until anyone says otherwise. */
export function lang(): Lang {
  const language = clientStore.get()?.language;
  return language ? toLang(language) : (told ?? 'en');
}

let last = lang();
function changed(): void {
  const now = lang();
  if (now === last) return;
  last = now;
  document.documentElement.lang = now;
  for (const fn of listeners) fn();
}
clientStore.subscribe(changed);

/** The player's language as the backend has it from the game server. */
export function tellLanguage(code: string | undefined): void {
  if (!code) return;
  told = toLang(code);
  changed();
  for (const fn of waiting.splice(0)) fn();
}

const waiting: (() => void)[] = [];

/**
 * Resolves once the language is known, for pages that write their words once: when the game
 * or the backend says it, or after a moment in English.
 */
export function languageKnown(): Promise<void> {
  return new Promise((resolve) => {
    if (clientStore.get()?.language || told) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      unsubscribe();
      resolve();
    };
    const timer = setTimeout(done, 1500);
    const unsubscribe = clientStore.subscribe(() => {
      if (clientStore.get()?.language) done();
    });
    waiting.push(done);
  });
}

/**
 * Strings of one part of the journey, kept in a file of their own (i18n-neon.ts, i18n-orbit.ts)
 * and merged in by the pages that need them. Russian falls back to English key by key.
 */
export function addStrings(more: { en: Record<string, string>; ru: Record<string, string> }): void {
  Object.assign(en, more.en);
  Object.assign(ru, more.ru);
}

export function t(key: Key | string, params: Record<string, string | number> = {}): string {
  const table: Record<string, string> = lang() === 'ru' ? ru : en;
  const text = table[key] ?? (en as Record<string, string>)[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in params ? String(params[name]) : `{${name}}`));
}

/** Russian plural for a count: 1 монета, 2 монеты, 5 монет. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** A feed entry or an error from the backend, which sends a key and its values, not text. */
export function message(entry: { key: string; params?: Record<string, string | number> }): string {
  const params = { ...(entry.params ?? {}) };
  if (typeof params.ware === 'string') params.ware = t('ware.' + params.ware);
  if (typeof params.game === 'string') params.game = t('arcade.' + params.game);
  return t(entry.key, params);
}

/** Calls `fn` whenever the player's language changes. */
export function onLanguage(fn: () => void): void {
  listeners.add(fn);
}
