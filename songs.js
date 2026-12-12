/**
 * Curated Hitster TV Song Catalog (1955 - 2024)
 * Mix of global English & Spanish/Latin classics across 7 decades with verified release years.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SONGS = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SONGS = [
    // 1950s
    { id: 's001', year: 1954, title: 'Rock Around the Clock', artist: 'Bill Haley & His Comets', lang: 'en' },
    { id: 's002', year: 1956, title: 'Hound Dog', artist: 'Elvis Presley', lang: 'en' },
    { id: 's003', year: 1957, title: 'Jailhouse Rock', artist: 'Elvis Presley', lang: 'en' },
    { id: 's004', year: 1958, title: 'Johnny B. Goode', artist: 'Chuck Berry', lang: 'en' },
    { id: 's005', year: 1958, title: 'La Bamba', artist: 'Ritchie Valens', lang: 'es' },
    { id: 's006', year: 1959, title: 'What\'d I Say', artist: 'Ray Charles', lang: 'en' },

    // 1960s
    { id: 's007', year: 1961, title: 'Stand by Me', artist: 'Ben E. King', lang: 'en' },
    { id: 's008', year: 1963, title: 'Be My Baby', artist: 'The Ronettes', lang: 'en' },
    { id: 's009', year: 1964, title: 'My Girl', artist: 'The Temptations', lang: 'en' },
    { id: 's010', year: 1965, title: '(I Can\'t Get No) Satisfaction', artist: 'The Rolling Stones', lang: 'en' },
    { id: 's011', year: 1965, title: 'Yesterday', artist: 'The Beatles', lang: 'en' },
    { id: 's012', year: 1966, title: 'Good Vibrations', artist: 'The Beach Boys', lang: 'en' },
    { id: 's013', year: 1966, title: 'Paint It, Black', artist: 'The Rolling Stones', lang: 'en' },
    { id: 's014', year: 1967, title: 'Respect', artist: 'Aretha Franklin', lang: 'en' },
    { id: 's015', year: 1967, title: 'Ain\'t No Mountain High Enough', artist: 'Marvin Gaye & Tammi Terrell', lang: 'en' },
    { id: 's016', year: 1968, title: 'Hey Jude', artist: 'The Beatles', lang: 'en' },
    { id: 's017', year: 1969, title: 'Here Comes the Sun', artist: 'The Beatles', lang: 'en' },
    { id: 's018', year: 1969, title: 'Sweet Caroline', artist: 'Neil Diamond', lang: 'en' },
    { id: 's019', year: 1969, title: 'Fortunate Son', artist: 'Creedence Clearwater Revival', lang: 'en' },

    // 1970s
    { id: 's020', year: 1970, title: 'El Triste', artist: 'José José', lang: 'es' },
    { id: 's021', year: 1971, title: 'Imagine', artist: 'John Lennon', lang: 'en' },
    { id: 's022', year: 1971, title: 'Stairway to Heaven', artist: 'Led Zeppelin', lang: 'en' },
    { id: 's023', year: 1972, title: 'Superstition', artist: 'Stevie Wonder', lang: 'en' },
    { id: 's024', year: 1973, title: 'Eres Tú', artist: 'Mocedades', lang: 'es' },
    { id: 's025', year: 1974, title: 'Waterloo', artist: 'ABBA', lang: 'en' },
    { id: 's026', year: 1975, title: 'Bohemian Rhapsody', artist: 'Queen', lang: 'en' },
    { id: 's027', year: 1976, title: 'Dancing Queen', artist: 'ABBA', lang: 'en' },
    { id: 's028', year: 1976, title: 'Hotel California', artist: 'Eagles', lang: 'en' },
    { id: 's029', year: 1977, title: 'Stayin\' Alive', artist: 'Bee Gees', lang: 'en' },
    { id: 's030', year: 1977, title: 'Dreams', artist: 'Fleetwood Mac', lang: 'en' },
    { id: 's031', year: 1978, title: 'September', artist: 'Earth, Wind & Fire', lang: 'en' },
    { id: 's032', year: 1978, title: 'I Will Survive', artist: 'Gloria Gaynor', lang: 'en' },
    { id: 's033', year: 1978, title: 'Vivir Así Es Morir de Amor', artist: 'Camilo Sesto', lang: 'es' },
    { id: 's034', year: 1979, title: 'Don\'t Stop Me Now', artist: 'Queen', lang: 'en' },
    { id: 's035', year: 1979, title: 'Highway to Hell', artist: 'AC/DC', lang: 'en' },

    // 1980s
    { id: 's036', year: 1980, title: 'Another One Bites the Dust', artist: 'Queen', lang: 'en' },
    { id: 's037', year: 1981, title: 'Don\'t Stop Believin\'', artist: 'Journey', lang: 'en' },
    { id: 's038', year: 1982, title: 'Africa', artist: 'Toto', lang: 'en' },
    { id: 's039', year: 1982, title: 'Eye of the Tiger', artist: 'Survivor', lang: 'en' },
    { id: 's040', year: 1983, title: 'Billie Jean', artist: 'Michael Jackson', lang: 'en' },
    { id: 's041', year: 1983, title: 'Every Breath You Take', artist: 'The Police', lang: 'en' },
    { id: 's042', year: 1983, title: 'Girls Just Want to Have Fun', artist: 'Cyndi Lauper', lang: 'en' },
    { id: 's043', year: 1984, title: 'Take On Me', artist: 'a-ha', lang: 'en' },
    { id: 's044', year: 1984, title: 'Purple Rain', artist: 'Prince', lang: 'en' },
    { id: 's045', year: 1984, title: 'Querida', artist: 'Juan Gabriel', lang: 'es' },
    { id: 's046', year: 1985, title: 'Everybody Wants to Rule the World', artist: 'Tears for Fears', lang: 'en' },
    { id: 's047', year: 1986, title: 'Livin\' on a Prayer', artist: 'Bon Jovi', lang: 'en' },
    { id: 's048', year: 1986, title: 'Persiana Americana', artist: 'Soda Stereo', lang: 'es' },
    { id: 's049', year: 1987, title: 'Ahora Te Puedes Marchar', artist: 'Luis Miguel', lang: 'es' },
    { id: 's050', year: 1987, title: 'Sweet Child O\' Mine', artist: 'Guns N\' Roses', lang: 'en' },
    { id: 's051', year: 1987, title: 'I Wanna Dance with Somebody', artist: 'Whitney Houston', lang: 'en' },
    { id: 's052', year: 1987, title: 'Never Gonna Give You Up', artist: 'Rick Astley', lang: 'en' },
    { id: 's053', year: 1988, title: 'Devuélveme a Mi Chica', artist: 'Hombres G', lang: 'es' },
    { id: 's054', year: 1989, title: 'Like a Prayer', artist: 'Madonna', lang: 'en' },

    // 1990s
    { id: 's055', year: 1990, title: 'De Música Ligera', artist: 'Soda Stereo', lang: 'es' },
    { id: 's056', year: 1991, title: 'Smells Like Teen Spirit', artist: 'Nirvana', lang: 'en' },
    { id: 's057', year: 1991, title: 'Losing My Religion', artist: 'R.E.M.', lang: 'en' },
    { id: 's058', year: 1992, title: 'Creep', artist: 'Radiohead', lang: 'en' },
    { id: 's059', year: 1993, title: 'What Is Love', artist: 'Haddaway', lang: 'en' },
    { id: 's060', year: 1993, title: 'La Flaca', artist: 'Jarabe de Palo', lang: 'es' },
    { id: 's061', year: 1994, title: 'Zombie', artist: 'The Cranberries', lang: 'en' },
    { id: 's062', year: 1994, title: 'Amor Prohibido', artist: 'Selena', lang: 'es' },
    { id: 's063', year: 1995, title: 'Wonderwall', artist: 'Oasis', lang: 'en' },
    { id: 's064', year: 1995, title: 'Gangsta\'s Paradise', artist: 'Coolio', lang: 'en' },
    { id: 's065', year: 1996, title: 'Wannabe', artist: 'Spice Girls', lang: 'en' },
    { id: 's066', year: 1996, title: 'Macarena', artist: 'Los del Río', lang: 'es' },
    { id: 's067', year: 1997, title: 'Corazón Partío', artist: 'Alejandro Sanz', lang: 'es' },
    { id: 's068', year: 1997, title: 'Song 2', artist: 'Blur', lang: 'en' },
    { id: 's069', year: 1998, title: '...Baby One More Time', artist: 'Britney Spears', lang: 'en' },
    { id: 's070', year: 1998, title: 'Ciega, Sordomuda', artist: 'Shakira', lang: 'es' },
    { id: 's071', year: 1999, title: 'Livin\' la Vida Loca', artist: 'Ricky Martin', lang: 'en' },
    { id: 's072', year: 1999, title: 'I Want It That Way', artist: 'Backstreet Boys', lang: 'en' },

    // 2000s
    { id: 's073', year: 2000, title: 'Yellow', artist: 'Coldplay', lang: 'en' },
    { id: 's074', year: 2000, title: 'One More Time', artist: 'Daft Punk', lang: 'en' },
    { id: 's075', year: 2001, title: 'Can\'t Get You Out of My Head', artist: 'Kylie Minogue', lang: 'en' },
    { id: 's076', year: 2001, title: 'La Camisa Negra', artist: 'Juanes', lang: 'es' },
    { id: 's077', year: 2002, title: 'Lose Yourself', artist: 'Eminem', lang: 'en' },
    { id: 's078', year: 2002, title: 'Aserejé', artist: 'Las Ketchup', lang: 'es' },
    { id: 's079', year: 2003, title: 'Hey Ya!', artist: 'OutKast', lang: 'en' },
    { id: 's080', year: 2003, title: 'Mr. Brightside', artist: 'The Killers', lang: 'en' },
    { id: 's081', year: 2003, title: 'Crazy in Love', artist: 'Beyoncé', lang: 'en' },
    { id: 's082', year: 2004, title: 'Gasolina', artist: 'Daddy Yankee', lang: 'es' },
    { id: 's083', year: 2005, title: 'Hips Don\'t Lie', artist: 'Shakira', lang: 'en' },
    { id: 's084', year: 2005, title: 'Feel Good Inc.', artist: 'Gorillaz', lang: 'en' },
    { id: 's085', year: 2006, title: 'Rehab', artist: 'Amy Winehouse', lang: 'en' },
    { id: 's086', year: 2006, title: 'Labios Compartidos', artist: 'Maná', lang: 'es' },
    { id: 's087', year: 2007, title: 'Umbrella', artist: 'Rihanna', lang: 'en' },
    { id: 's088', year: 2008, title: 'Viva la Vida', artist: 'Coldplay', lang: 'en' },
    { id: 's089', year: 2008, title: 'Poker Face', artist: 'Lady Gaga', lang: 'en' },
    { id: 's090', year: 2009, title: 'I Gotta Feeling', artist: 'The Black Eyed Peas', lang: 'en' },

    // 2010s
    { id: 's091', year: 2010, title: 'Rolling in the Deep', artist: 'Adele', lang: 'en' },
    { id: 's092', year: 2010, title: 'Danza Kuduro', artist: 'Don Omar', lang: 'es' },
    { id: 's093', year: 2011, title: 'Somebody That I Used to Know', artist: 'Gotye', lang: 'en' },
    { id: 's094', year: 2011, title: 'Levels', artist: 'Avicii', lang: 'en' },
    { id: 's095', year: 2012, title: 'Gangnam Style', artist: 'PSY', lang: 'en' },
    { id: 's096', year: 2013, title: 'Get Lucky', artist: 'Daft Punk', lang: 'en' },
    { id: 's097', year: 2013, title: 'Propuesta Indecente', artist: 'Romeo Santos', lang: 'es' },
    { id: 's098', year: 2014, title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', lang: 'en' },
    { id: 's099', year: 2014, title: 'Bailando', artist: 'Enrique Iglesias', lang: 'es' },
    { id: 's100', year: 2015, title: 'Can\'t Feel My Face', artist: 'The Weeknd', lang: 'en' },
    { id: 's101', year: 2016, title: 'Starboy', artist: 'The Weeknd', lang: 'en' },
    { id: 's102', year: 2017, title: 'Despacito', artist: 'Luis Fonsi & Daddy Yankee', lang: 'es' },
    { id: 's103', year: 2017, title: 'Shape of You', artist: 'Ed Sheeran', lang: 'en' },
    { id: 's104', year: 2018, title: 'Con Altura', artist: 'ROSALÍA & J Balvin', lang: 'es' },
    { id: 's105', year: 2019, title: 'Blinding Lights', artist: 'The Weeknd', lang: 'en' },
    { id: 's106', year: 2019, title: 'Bad Guy', artist: 'Billie Eilish', lang: 'en' },
    { id: 's107', year: 2019, title: 'Tusa', artist: 'KAROL G & Nicki Minaj', lang: 'es' },

    // 2020s
    { id: 's108', year: 2020, title: 'Levitating', artist: 'Dua Lipa', lang: 'en' },
    { id: 's109', year: 2020, title: 'Dákiti', artist: 'Bad Bunny & Jhay Cortez', lang: 'es' },
    { id: 's110', year: 2021, title: 'As It Was', artist: 'Harry Styles', lang: 'en' },
    { id: 's111', year: 2021, title: 'Todo De Ti', artist: 'Rauw Alejandro', lang: 'es' },
    { id: 's112', year: 2022, title: 'Tití Me Preguntó', artist: 'Bad Bunny', lang: 'es' },
    { id: 's113', year: 2022, title: 'Bzrp Music Sessions, Vol. 52', artist: 'Bizarrap & Quevedo', lang: 'es' },
    { id: 's114', year: 2023, title: 'Flowers', artist: 'Miley Cyrus', lang: 'en' },
    { id: 's115', year: 2023, title: 'Ella Baila Sola', artist: 'Eslabón Armado & Peso Pluma', lang: 'es' },
    { id: 's116', year: 2024, title: 'Espresso', artist: 'Sabrina Carpenter', lang: 'en' }
  ];

  // Note subtle release-year corrections: La Flaca = 1996, La Camisa Negra = 2005, Con Altura = 2019, As It Was = 2022
  const YEAR_FIXES = {
    s060: 1996,
    s076: 2005,
    s104: 2019,
    s110: 2022
  };
  for (let i = 0; i < SONGS.length; i++) {
    if (YEAR_FIXES[SONGS[i].id]) SONGS[i].year = YEAR_FIXES[SONGS[i].id];
  }

  return SONGS;
});
