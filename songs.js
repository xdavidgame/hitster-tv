/**
 * Hitster TV — Catálogo Musical y 9 Expansiones Combinables
 * Funciona tanto en Node.js (CommonJS) como en el navegador (window.HITSTER_CATALOG).
 */
(function (root, factory) {
  const catalog = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = catalog;
  } else {
    root.HITSTER_CATALOG = catalog;
    root.SONGS = catalog.SONGS;
    root.EXPANSIONS = catalog.EXPANSIONS;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EXPANSIONS = [
    {
      id: 'espanol',
      name: '100% en Español',
      shortName: 'Español',
      icon: '🇪🇸',
      category: 'Idioma',
      description: 'Clásicos y éxitos inolvidables cantados en español'
    },
    {
      id: 'rock',
      name: 'Rock',
      shortName: 'Rock',
      icon: '🎸',
      category: 'Género',
      description: 'Himnos del rock clásico, alternativo y rock en tu idioma'
    },
    {
      id: 'fiesta_latina',
      name: 'Fiesta Latina / Perreo / Cumbia',
      shortName: 'Fiesta Latina',
      icon: '💃',
      category: 'Mood',
      description: 'Reggaetón, perreo, cumbia, salsa, merengue y bachata para bailar'
    },
    {
      id: 'era_60s_70s',
      name: '60s–70s',
      shortName: '60s–70s',
      icon: '🕺',
      category: 'Época',
      description: 'Soul, disco, psicodelia, balada setentera y rock clásico'
    },
    {
      id: 'era_80s',
      name: '80s',
      shortName: '80s',
      icon: '📼',
      category: 'Época',
      description: 'Synth-pop, new wave, íconos ochenteros y baladas de oro'
    },
    {
      id: 'era_90s_00s',
      name: '90s–2000s',
      shortName: '90s–2000s',
      icon: '💿',
      category: 'Época',
      description: 'Pop noventero, grunge, eurodance, R&B y hits dosmileros'
    },
    {
      id: 'pop_moderno',
      name: 'Pop Moderno',
      shortName: 'Pop Moderno',
      icon: '✨',
      category: 'Época / Género',
      description: 'Éxitos globales del pop de los 2010s hasta hoy'
    },
    {
      id: 'soundtracks',
      name: 'Soundtracks',
      shortName: 'Soundtracks',
      icon: '🎬',
      category: 'Mood',
      description: 'Canciones legendarias de películas y series inolvidables'
    },
    {
      id: 'cortavenas',
      name: 'Cortavenas',
      shortName: 'Cortavenas',
      icon: '💔',
      category: 'Mood',
      description: 'Despecho, baladas desgarradoras, dolidas y power ballads'
    }
  ];

  // Raw catalog; epoch and "espanol" expansions are also auto-enriched consistently below
  const RAW_SONGS = [
    // === 50s / 60s / 70s ===
    { id: 's001', year: 1957, title: 'Jailhouse Rock', artist: 'Elvis Presley', lang: 'en', expansions: ['rock'] },
    { id: 's002', year: 1958, title: 'Johnny B. Goode', artist: 'Chuck Berry', lang: 'en', expansions: ['rock', 'soundtracks'], movie: 'Back to the Future' },
    { id: 's003', year: 1958, title: 'La Bamba', artist: 'Ritchie Valens', lang: 'es', expansions: ['espanol', 'rock', 'fiesta_latina', 'soundtracks'], movie: 'La Bamba' },

    { id: 's004', year: 1961, title: 'Stand by Me', artist: 'Ben E. King', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Stand by Me' },
    { id: 's005', year: 1963, title: 'Be My Baby', artist: 'The Ronettes', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Dirty Dancing' },
    { id: 's006', year: 1964, title: 'My Girl', artist: 'The Temptations', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'My Girl' },
    { id: 's007', year: 1965, title: '(I Can\'t Get No) Satisfaction', artist: 'The Rolling Stones', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's008', year: 1965, title: 'Yesterday', artist: 'The Beatles', lang: 'en', expansions: ['era_60s_70s', 'rock', 'cortavenas'] },
    { id: 's009', year: 1966, title: 'Good Vibrations', artist: 'The Beach Boys', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's010', year: 1966, title: 'Paint It, Black', artist: 'The Rolling Stones', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's011', year: 1967, title: 'Respect', artist: 'Aretha Franklin', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's012', year: 1967, title: 'Ain\'t No Mountain High Enough', artist: 'Marvin Gaye & Tammi Terrell', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Guardians of the Galaxy' },
    { id: 's013', year: 1968, title: 'Hey Jude', artist: 'The Beatles', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's014', year: 1969, title: 'Here Comes the Sun', artist: 'The Beatles', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's015', year: 1969, title: 'Sweet Caroline', artist: 'Neil Diamond', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's016', year: 1969, title: 'Fortunate Son', artist: 'Creedence Clearwater Revival', lang: 'en', expansions: ['era_60s_70s', 'rock', 'soundtracks'], movie: 'Forrest Gump' },

    { id: 's017', year: 1970, title: 'El Triste', artist: 'José José', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's018', year: 1971, title: 'Imagine', artist: 'John Lennon', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's019', year: 1971, title: 'Stairway to Heaven', artist: 'Led Zeppelin', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's020', year: 1972, title: 'Superstition', artist: 'Stevie Wonder', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's021', year: 1972, title: 'Un Beso y una Flor', artist: 'Nino Bravo', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's022', year: 1972, title: 'Rocket Man', artist: 'Elton John', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's023', year: 1973, title: 'Eres Tú', artist: 'Mocedades', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's024', year: 1974, title: 'Waterloo', artist: 'ABBA', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's025', year: 1974, title: 'Hooked on a Feeling', artist: 'Blue Swede', lang: 'en', expansions: ['era_60s_70s', 'rock', 'soundtracks'], movie: 'Guardians of the Galaxy' },
    { id: 's026', year: 1975, title: 'Bohemian Rhapsody', artist: 'Queen', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's027', year: 1976, title: 'Dancing Queen', artist: 'ABBA', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Mamma Mia!' },
    { id: 's028', year: 1976, title: 'Hotel California', artist: 'Eagles', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's029', year: 1977, title: 'Stayin\' Alive', artist: 'Bee Gees', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Saturday Night Fever' },
    { id: 's030', year: 1977, title: 'Dreams', artist: 'Fleetwood Mac', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's031', year: 1977, title: 'Gavilán o Paloma', artist: 'José José', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's032', year: 1977, title: 'Amar y Querer', artist: 'José José', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's033', year: 1978, title: 'September', artist: 'Earth, Wind & Fire', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's034', year: 1978, title: 'I Will Survive', artist: 'Gloria Gaynor', lang: 'en', expansions: ['era_60s_70s', 'cortavenas'] },
    { id: 's035', year: 1978, title: 'Vivir Así Es Morir de Amor', artist: 'Camilo Sesto', lang: 'es', expansions: ['espanol', 'era_60s_70s', 'cortavenas'] },
    { id: 's036', year: 1978, title: 'You\'re the One That I Want', artist: 'John Travolta & Olivia Newton-John', lang: 'en', expansions: ['era_60s_70s', 'soundtracks'], movie: 'Grease' },
    { id: 's037', year: 1978, title: 'Y.M.C.A.', artist: 'Village People', lang: 'en', expansions: ['era_60s_70s'] },
    { id: 's038', year: 1979, title: 'Don\'t Stop Me Now', artist: 'Queen', lang: 'en', expansions: ['era_60s_70s', 'rock'] },
    { id: 's039', year: 1979, title: 'Highway to Hell', artist: 'AC/DC', lang: 'en', expansions: ['era_60s_70s', 'rock'] },

    // === 80s ===
    { id: 's040', year: 1980, title: 'Another One Bites the Dust', artist: 'Queen', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's041', year: 1980, title: 'Back in Black', artist: 'AC/DC', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks'], movie: 'Iron Man' },
    { id: 's042', year: 1981, title: 'Don\'t Stop Believin\'', artist: 'Journey', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's043', year: 1981, title: 'La Gata Bajo la Lluvia', artist: 'Rocío Dúrcal', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's044', year: 1981, title: 'Él Me Mintió', artist: 'Amanda Miguel', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's045', year: 1982, title: 'Africa', artist: 'Toto', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's046', year: 1982, title: 'Eye of the Tiger', artist: 'Survivor', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks'], movie: 'Rocky III' },
    { id: 's047', year: 1983, title: 'Billie Jean', artist: 'Michael Jackson', lang: 'en', expansions: ['era_80s'] },
    { id: 's048', year: 1983, title: 'Every Breath You Take', artist: 'The Police', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's049', year: 1983, title: 'Girls Just Want to Have Fun', artist: 'Cyndi Lauper', lang: 'en', expansions: ['era_80s'] },
    { id: 's050', year: 1983, title: 'Sweet Dreams (Are Made of This)', artist: 'Eurythmics', lang: 'en', expansions: ['era_80s'] },
    { id: 's051', year: 1983, title: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler', lang: 'en', expansions: ['era_80s', 'cortavenas'] },
    { id: 's052', year: 1983, title: 'Flashdance... What a Feeling', artist: 'Irene Cara', lang: 'en', expansions: ['era_80s', 'soundtracks'], movie: 'Flashdance' },
    { id: 's053', year: 1984, title: 'Take On Me', artist: 'a-ha', lang: 'en', expansions: ['era_80s'] },
    { id: 's054', year: 1984, title: 'Purple Rain', artist: 'Prince', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks', 'cortavenas'], movie: 'Purple Rain' },
    { id: 's055', year: 1984, title: 'Querida', artist: 'Juan Gabriel', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's056', year: 1984, title: 'Amor Eterno', artist: 'Rocío Dúrcal', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's057', year: 1984, title: 'Yo No Te Pido la Luna', artist: 'Daniela Romo', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's058', year: 1984, title: 'Ghostbusters', artist: 'Ray Parker Jr.', lang: 'en', expansions: ['era_80s', 'soundtracks'], movie: 'Ghostbusters' },
    { id: 's059', year: 1984, title: 'Careless Whisper', artist: 'George Michael', lang: 'en', expansions: ['era_80s', 'cortavenas'] },
    { id: 's060', year: 1985, title: 'Everybody Wants to Rule the World', artist: 'Tears for Fears', lang: 'en', expansions: ['era_80s'] },
    { id: 's061', year: 1985, title: 'Don\'t You (Forget About Me)', artist: 'Simple Minds', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks'], movie: 'The Breakfast Club' },
    { id: 's062', year: 1985, title: 'The Power of Love', artist: 'Huey Lewis & The News', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks'], movie: 'Back to the Future' },
    { id: 's063', year: 1985, title: 'Running Up That Hill (A Deal with God)', artist: 'Kate Bush', lang: 'en', expansions: ['era_80s', 'soundtracks'], movie: 'Stranger Things' },
    { id: 's064', year: 1986, title: 'Livin\' on a Prayer', artist: 'Bon Jovi', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's065', year: 1986, title: 'Persiana Americana', artist: 'Soda Stereo', lang: 'es', expansions: ['espanol', 'era_80s', 'rock'] },
    { id: 's066', year: 1986, title: 'Hasta Que Te Conocí', artist: 'Juan Gabriel', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's067', year: 1986, title: 'Hijo de la Luna', artist: 'Mecano', lang: 'es', expansions: ['espanol', 'era_80s'] },
    { id: 's068', year: 1986, title: 'Take My Breath Away', artist: 'Berlin', lang: 'en', expansions: ['era_80s', 'soundtracks', 'cortavenas'], movie: 'Top Gun' },
    { id: 's069', year: 1986, title: 'Danger Zone', artist: 'Kenny Loggins', lang: 'en', expansions: ['era_80s', 'rock', 'soundtracks'], movie: 'Top Gun' },
    { id: 's070', year: 1987, title: 'Ahora Te Puedes Marchar', artist: 'Luis Miguel', lang: 'es', expansions: ['espanol', 'era_80s', 'fiesta_latina'] },
    { id: 's071', year: 1987, title: 'Sweet Child O\' Mine', artist: 'Guns N\' Roses', lang: 'en', expansions: ['era_80s', 'rock'] },
    { id: 's072', year: 1987, title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston', lang: 'en', expansions: ['era_80s'] },
    { id: 's073', year: 1987, title: 'Never Gonna Give You Up', artist: 'Rick Astley', lang: 'en', expansions: ['era_80s'] },
    { id: 's074', year: 1987, title: '(I\'ve Had) The Time of My Life', artist: 'Bill Medley & Jennifer Warnes', lang: 'en', expansions: ['era_80s', 'soundtracks'], movie: 'Dirty Dancing' },
    { id: 's075', year: 1988, title: 'Devuélveme a Mi Chica', artist: 'Hombres G', lang: 'es', expansions: ['espanol', 'era_80s', 'rock'] },
    { id: 's076', year: 1988, title: 'La Incondicional', artist: 'Luis Miguel', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's077', year: 1988, title: 'Culpable o No', artist: 'Luis Miguel', lang: 'es', expansions: ['espanol', 'era_80s', 'cortavenas'] },
    { id: 's078', year: 1989, title: 'Like a Prayer', artist: 'Madonna', lang: 'en', expansions: ['era_80s'] },

    // === 90s – 2000s ===
    { id: 's079', year: 1990, title: 'De Música Ligera', artist: 'Soda Stereo', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's080', year: 1990, title: 'La Célula Que Explota', artist: 'Caifanes', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock', 'cortavenas'] },
    { id: 's081', year: 1990, title: 'La Bilirrubina', artist: 'Juan Luis Guerra', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's082', year: 1990, title: 'Rayando el Sol', artist: 'Maná', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock', 'cortavenas'] },
    { id: 's083', year: 1991, title: 'Smells Like Teen Spirit', artist: 'Nirvana', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's084', year: 1991, title: 'Losing My Religion', artist: 'R.E.M.', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's085', year: 1991, title: 'Enter Sandman', artist: 'Metallica', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's086', year: 1992, title: 'Creep', artist: 'Radiohead', lang: 'en', expansions: ['era_90s_00s', 'rock', 'cortavenas'] },
    { id: 's087', year: 1992, title: 'Como la Flor', artist: 'Selena', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina', 'cortavenas'] },
    { id: 's088', year: 1992, title: 'Oye Mi Amor', artist: 'Maná', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock', 'fiesta_latina'] },
    { id: 's089', year: 1992, title: 'I Will Always Love You', artist: 'Whitney Houston', lang: 'en', expansions: ['era_90s_00s', 'soundtracks', 'cortavenas'], movie: 'The Bodyguard' },
    { id: 's090', year: 1993, title: 'What Is Love', artist: 'Haddaway', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's091', year: 1993, title: 'Hasta Que Me Olvides', artist: 'Luis Miguel', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's092', year: 1994, title: 'Zombie', artist: 'The Cranberries', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's093', year: 1994, title: 'Amor Prohibido', artist: 'Selena', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's094', year: 1994, title: 'Bidi Bidi Bom Bom', artist: 'Selena', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's095', year: 1994, title: 'Lamento Boliviano', artist: 'Los Enanitos Verdes', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's096', year: 1994, title: 'Afuera', artist: 'Caifanes', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's097', year: 1994, title: 'Ingrata', artist: 'Café Tacvba', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock', 'fiesta_latina'] },
    { id: 's098', year: 1994, title: 'Circle of Life', artist: 'Elton John', lang: 'en', expansions: ['era_90s_00s', 'soundtracks'], movie: 'El Rey León' },
    { id: 's099', year: 1995, title: 'Wonderwall', artist: 'Oasis', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's100', year: 1995, title: 'Gangsta\'s Paradise', artist: 'Coolio', lang: 'en', expansions: ['era_90s_00s', 'soundtracks'], movie: 'Dangerous Minds' },
    { id: 's101', year: 1995, title: 'I\'ll Be There for You', artist: 'The Rembrandts', lang: 'en', expansions: ['era_90s_00s', 'soundtracks'], movie: 'Friends' },
    { id: 's102', year: 1995, title: 'La Chona', artist: 'Los Tucanes de Tijuana', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's103', year: 1995, title: 'No Rompas Más', artist: 'Caballo Dorado', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's104', year: 1995, title: 'Antología', artist: 'Shakira', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's105', year: 1996, title: 'Wannabe', artist: 'Spice Girls', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's106', year: 1996, title: 'Macarena', artist: 'Los del Río', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's107', year: 1996, title: 'Cómo Te Voy a Olvidar', artist: 'Los Ángeles Azules', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina', 'cortavenas'] },
    { id: 's108', year: 1996, title: 'La Flaca', artist: 'Jarabe de Palo', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's109', year: 1997, title: 'Corazón Partío', artist: 'Alejandro Sanz', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's110', year: 1997, title: 'Si Tú Supieras', artist: 'Alejandro Fernández', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's111', year: 1997, title: 'Song 2', artist: 'Blur', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's112', year: 1997, title: 'My Heart Will Go On', artist: 'Céline Dion', lang: 'en', expansions: ['era_90s_00s', 'soundtracks', 'cortavenas'], movie: 'Titanic' },
    { id: 's113', year: 1998, title: '...Baby One More Time', artist: 'Britney Spears', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's114', year: 1998, title: 'Ciega, Sordomuda', artist: 'Shakira', lang: 'es', expansions: ['espanol', 'era_90s_00s'] },
    { id: 's115', year: 1998, title: 'Suavemente', artist: 'Elvis Crespo', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's116', year: 1998, title: 'La Vida Es un Carnaval', artist: 'Celia Cruz', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's117', year: 1998, title: 'I Don\'t Want to Miss a Thing', artist: 'Aerosmith', lang: 'en', expansions: ['era_90s_00s', 'rock', 'soundtracks', 'cortavenas'], movie: 'Armageddon' },
    { id: 's118', year: 1999, title: 'Livin\' la Vida Loca', artist: 'Ricky Martin', lang: 'en', expansions: ['era_90s_00s', 'fiesta_latina'] },
    { id: 's119', year: 1999, title: 'I Want It That Way', artist: 'Backstreet Boys', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's120', year: 1999, title: 'Californication', artist: 'Red Hot Chili Peppers', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's121', year: 1999, title: 'All Star', artist: 'Smash Mouth', lang: 'en', expansions: ['era_90s_00s', 'rock', 'soundtracks'], movie: 'Shrek' },
    { id: 's122', year: 1999, title: '17 Años', artist: 'Los Ángeles Azules', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's123', year: 1999, title: 'Por Amarte Así', artist: 'Cristian Castro', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },

    { id: 's124', year: 2000, title: 'Yellow', artist: 'Coldplay', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's125', year: 2000, title: 'In the End', artist: 'Linkin Park', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's126', year: 2000, title: 'One More Time', artist: 'Daft Punk', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's127', year: 2000, title: 'Rata de Dos Patas', artist: 'Paquita la del Barrio', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's128', year: 2001, title: 'Entra en Mi Vida', artist: 'Sin Bandera', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's129', year: 2001, title: 'Azul', artist: 'Cristian Castro', lang: 'es', expansions: ['espanol', 'era_90s_00s'] },
    { id: 's130', year: 2002, title: 'Lose Yourself', artist: 'Eminem', lang: 'en', expansions: ['era_90s_00s', 'soundtracks'], movie: '8 Mile' },
    { id: 's131', year: 2003, title: 'Hey Ya!', artist: 'OutKast', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's132', year: 2003, title: 'Mr. Brightside', artist: 'The Killers', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's133', year: 2003, title: 'Seven Nation Army', artist: 'The White Stripes', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's134', year: 2003, title: 'Crazy in Love', artist: 'Beyoncé', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's135', year: 2003, title: 'Eres', artist: 'Café Tacvba', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's136', year: 2003, title: 'Dile', artist: 'Don Omar', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's137', year: 2004, title: 'Gasolina', artist: 'Daddy Yankee', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's138', year: 2004, title: 'Sálvame', artist: 'RBD', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's139', year: 2004, title: 'Me Dediqué a Perderte', artist: 'Alejandro Fernández', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's140', year: 2005, title: 'Hips Don\'t Lie', artist: 'Shakira', lang: 'en', expansions: ['era_90s_00s', 'fiesta_latina'] },
    { id: 's141', year: 2005, title: 'Feel Good Inc.', artist: 'Gorillaz', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's142', year: 2005, title: 'La Camisa Negra', artist: 'Juanes', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's143', year: 2005, title: 'Atrévete-Te-Te', artist: 'Calle 13', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'fiesta_latina'] },
    { id: 's144', year: 2005, title: 'Noviembre Sin Ti', artist: 'Reik', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's145', year: 2006, title: 'Rosa Pastel', artist: 'Belanova', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },
    { id: 's146', year: 2006, title: 'Limón y Sal', artist: 'Julieta Venegas', lang: 'es', expansions: ['espanol', 'era_90s_00s'] },
    { id: 's147', year: 2006, title: 'Labios Compartidos', artist: 'Maná', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'rock'] },
    { id: 's148', year: 2007, title: 'Umbrella', artist: 'Rihanna', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's149', year: 2008, title: 'Viva la Vida', artist: 'Coldplay', lang: 'en', expansions: ['era_90s_00s', 'rock'] },
    { id: 's150', year: 2008, title: 'Poker Face', artist: 'Lady Gaga', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's151', year: 2009, title: 'I Gotta Feeling', artist: 'The Black Eyed Peas', lang: 'en', expansions: ['era_90s_00s'] },
    { id: 's152', year: 2009, title: 'Mientes', artist: 'Camila', lang: 'es', expansions: ['espanol', 'era_90s_00s', 'cortavenas'] },

    // === 2010s – 2020s (Pop Moderno, Fiesta Latina, Soundtracks, Cortavenas, Rock) ===
    { id: 's153', year: 2010, title: 'Rolling in the Deep', artist: 'Adele', lang: 'en', expansions: ['pop_moderno', 'cortavenas'] },
    { id: 's154', year: 2010, title: 'Firework', artist: 'Katy Perry', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's155', year: 2010, title: 'Danza Kuduro', artist: 'Don Omar', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'soundtracks'], movie: 'Fast Five' },
    { id: 's156', year: 2011, title: 'Someone Like You', artist: 'Adele', lang: 'en', expansions: ['pop_moderno', 'cortavenas'] },
    { id: 's157', year: 2011, title: 'Labios Rotos', artist: 'Zoé', lang: 'es', expansions: ['espanol', 'rock'] },
    { id: 's158', year: 2012, title: 'Skyfall', artist: 'Adele', lang: 'en', expansions: ['pop_moderno', 'soundtracks'], movie: '007: Skyfall' },
    { id: 's159', year: 2013, title: 'Do I Wanna Know?', artist: 'Arctic Monkeys', lang: 'en', expansions: ['rock'] },
    { id: 's160', year: 2013, title: 'Get Lucky', artist: 'Daft Punk', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's161', year: 2013, title: 'Propuesta Indecente', artist: 'Romeo Santos', lang: 'es', expansions: ['espanol', 'fiesta_latina'] },
    { id: 's162', year: 2013, title: 'Happy', artist: 'Pharrell Williams', lang: 'en', expansions: ['pop_moderno', 'soundtracks'], movie: 'Mi Villano Favorito 2' },
    { id: 's163', year: 2013, title: 'Let It Go', artist: 'Idina Menzel', lang: 'en', expansions: ['pop_moderno', 'soundtracks'], movie: 'Frozen' },
    { id: 's164', year: 2014, title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's165', year: 2014, title: 'Shake It Off', artist: 'Taylor Swift', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's166', year: 2014, title: 'Bailando', artist: 'Enrique Iglesias', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's167', year: 2015, title: 'Can\'t Feel My Face', artist: 'The Weeknd', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's168', year: 2015, title: 'Tu Falta de Querer', artist: 'Mon Laferte', lang: 'es', expansions: ['espanol', 'cortavenas'] },
    { id: 's169', year: 2015, title: 'Hasta la Raíz', artist: 'Natalia Lafourcade', lang: 'es', expansions: ['espanol', 'pop_moderno'] },
    { id: 's170', year: 2015, title: 'See You Again', artist: 'Wiz Khalifa ft. Charlie Puth', lang: 'en', expansions: ['pop_moderno', 'soundtracks', 'cortavenas'], movie: 'Rápidos y Furiosos 7' },
    { id: 's171', year: 2016, title: 'Starboy', artist: 'The Weeknd', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's172', year: 2016, title: 'City of Stars', artist: 'Ryan Gosling & Emma Stone', lang: 'en', expansions: ['soundtracks'], movie: 'La La Land' },
    { id: 's173', year: 2017, title: 'Despacito', artist: 'Luis Fonsi & Daddy Yankee', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's174', year: 2017, title: 'Mi Gente', artist: 'J Balvin & Willy William', lang: 'es', expansions: ['espanol', 'fiesta_latina'] },
    { id: 's175', year: 2017, title: 'Adiós Amor', artist: 'Christian Nodal', lang: 'es', expansions: ['espanol', 'cortavenas'] },
    { id: 's176', year: 2017, title: 'Recuérdame', artist: 'Carlos Rivera', lang: 'es', expansions: ['espanol', 'soundtracks', 'cortavenas'], movie: 'Coco' },
    { id: 's177', year: 2017, title: 'Shape of You', artist: 'Ed Sheeran', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's178', year: 2018, title: 'Shallow', artist: 'Lady Gaga & Bradley Cooper', lang: 'en', expansions: ['pop_moderno', 'soundtracks', 'cortavenas'], movie: 'A Star Is Born' },
    { id: 's179', year: 2018, title: 'Sunflower', artist: 'Post Malone & Swae Lee', lang: 'en', expansions: ['pop_moderno', 'soundtracks'], movie: 'Spider-Man: Un Nuevo Universo' },
    { id: 's180', year: 2019, title: 'Blinding Lights', artist: 'The Weeknd', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's181', year: 2019, title: 'Bad Guy', artist: 'Billie Eilish', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's182', year: 2019, title: 'Don\'t Start Now', artist: 'Dua Lipa', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's183', year: 2019, title: 'Cruel Summer', artist: 'Taylor Swift', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's184', year: 2019, title: 'Tusa', artist: 'KAROL G & Nicki Minaj', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno', 'cortavenas'] },
    { id: 's185', year: 2019, title: 'Con Altura', artist: 'ROSALÍA & J Balvin', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's186', year: 2020, title: 'Levitating', artist: 'Dua Lipa', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's187', year: 2020, title: 'Dákiti', artist: 'Bad Bunny & Jhay Cortez', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's188', year: 2020, title: 'Safaera', artist: 'Bad Bunny', lang: 'es', expansions: ['espanol', 'fiesta_latina'] },
    { id: 's189', year: 2021, title: 'drivers license', artist: 'Olivia Rodrigo', lang: 'en', expansions: ['pop_moderno', 'cortavenas'] },
    { id: 's190', year: 2021, title: 'Pepas', artist: 'Farruko', lang: 'es', expansions: ['espanol', 'fiesta_latina'] },
    { id: 's191', year: 2021, title: 'Todo De Ti', artist: 'Rauw Alejandro', lang: 'es', expansions: ['espanol', 'pop_moderno', 'fiesta_latina'] },
    { id: 's192', year: 2022, title: 'As It Was', artist: 'Harry Styles', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's193', year: 2022, title: 'Tití Me Preguntó', artist: 'Bad Bunny', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's194', year: 2022, title: 'Provenza', artist: 'KAROL G', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's195', year: 2022, title: 'Bzrp Music Sessions, Vol. 52', artist: 'Bizarrap & Quevedo', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'pop_moderno'] },
    { id: 's196', year: 2023, title: 'Flowers', artist: 'Miley Cyrus', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's197', year: 2023, title: 'Dance the Night', artist: 'Dua Lipa', lang: 'en', expansions: ['pop_moderno', 'soundtracks'], movie: 'Barbie' },
    { id: 's198', year: 2023, title: 'Un x100to', artist: 'Grupo Frontera & Bad Bunny', lang: 'es', expansions: ['espanol', 'fiesta_latina', 'cortavenas'] },
    { id: 's199', year: 2024, title: 'Espresso', artist: 'Sabrina Carpenter', lang: 'en', expansions: ['pop_moderno'] },
    { id: 's200', year: 2024, title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', lang: 'en', expansions: ['pop_moderno', 'cortavenas'] }
  ];

  // Ensure consistent epoch & language expansion tags across every song
  const SONGS = RAW_SONGS.map((song) => {
    const tags = new Set(song.expansions || []);
    if (song.lang === 'es') tags.add('espanol');
    if (song.year >= 1960 && song.year <= 1979) tags.add('era_60s_70s');
    if (song.year >= 1980 && song.year <= 1989) tags.add('era_80s');
    if (song.year >= 1990 && song.year <= 2009) tags.add('era_90s_00s');
    return {
      ...song,
      expansions: Array.from(tags)
    };
  });

  function filterByExpansions(selectedIds) {
    const active = Array.isArray(selectedIds) && selectedIds.length > 0
      ? new Set(selectedIds)
      : new Set(EXPANSIONS.map((e) => e.id));
    return SONGS.filter((song) => song.expansions.some((expId) => active.has(expId)));
  }

  return {
    EXPANSIONS,
    SONGS,
    filterByExpansions
  };
});
