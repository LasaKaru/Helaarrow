# How to say the names

Two ways to make ElevenLabs say a name right:

1. **Alias** (works on every model): the name is replaced by a spelling the voice reads correctly.
   Put the aliases below into a **pronunciation dictionary** (Studio or the API: Pronunciation
   dictionaries › add rules › type "alias") and attach it to every project. Or just type the alias
   spelling straight into the script line.
2. **Phoneme** (IPA): exact, but only some models honour phoneme rules; use the alias if a phoneme
   rule is ignored.

If a name still sounds wrong, try writing it with hyphens or a comma pause (`Si-gi-ri-ya`).

| Word | Say it | Alias spelling to use | IPA |
| --- | --- | --- | --- |
| HELARROW / Helarrow | HELL-arrow (Hela + arrow) | Hell-arrow | ˈhɛlˌæroʊ |
| Hela | HEH-la | Heh-la | ˈhɛlə |
| HelaO2 | Hela O two | Heh-la O two | ˈhɛlə oʊ tuː |
| Yaksha / Yakshas | YUCK-sha(s) | Yuck-sha / Yuck-shas | ˈjʌkʃə(z) |
| Sigiriya | SI-gi-ri-ya | Sigi-ree-ya | ˈsɪɡɪrɪjə |
| Anuradhapura | a-noo-RAA-dha-poo-ra | Anoo-raada-poora | ʌnuˈrɑːd̪əpʊrə |
| Kastane | KAST-a-nay | Kast-a-nay | ˈkæstəneɪ |
| Kumara | KOO-ma-ra | Koo-ma-ra | ˈkuːmərə |
| Mei | MAY | May | meɪ |
| Elowen | EL-o-wen | Ello-wen | ˈɛloʊwɛn |
| Arun | A-roon | Ah-roon | ˈɑːruːn |
| Rakta | RUCK-ta | Ruck-ta | ˈrʌktə |
| Kalu | KAA-loo | Kah-loo | ˈkɑːluː |
| Galle | GAWL | Gawl | ɡɔːl |
| Knuckles (range) | as in English | Knuckles | ˈnʌkəlz |
| Ravana | RAA-va-na | Rah-va-na | ˈrɑːvənə |
| Bagan | ba-GAHN | Ba-gahn | bəˈɡɑːn |
| Angkor | ANG-kor | Ang-kor | ˈæŋkɔːr |
| Joseon | JOH-son | Joe-sun | ˈdʒoʊsʌn |
| Hanyang | HAHN-yahng | Hahn-yahng | ˈhɑːnjɑːŋ |
| Yamato | ya-MAH-toh | Ya-mah-toe | jəˈmɑːtoʊ |
| Kyōhana | KYOH-ha-na | Kyo-ha-na | ˈkjoʊhɑːnə |
| Inari | ee-NAH-ree | Ee-nah-ree | iˈnɑːri |
| Hạ Long | HAH LONG | Ha Long | hɑː lɒŋ |
| Ayutthaya | a-YOO-ta-ya | Ah-yoo-ta-ya | əˈjuːtəjə |
| Mont-Saint-Michel | MON san mee-SHELL | Mon san mee-shell | mɔ̃ sɛ̃ miʃɛl |
| Gévaudan | ZHAY-voh-dahn | Zhay-voh-dahn | ʒevodɑ̃ |
| Wawel | VAH-vel | Vah-vel | ˈvavɛl |
| Tenochtitlan | teh-noch-TEET-lahn | Teh-notch-teet-lahn | tenot͡ʃˈtit͡ɬan |
| Anatolia | an-a-TOH-lee-a | Anna-toe-lee-a | ˌænəˈtoʊliə |
| Himalaya | him-a-LAY-a | Him-a-lay-a | ˌhɪməˈleɪə |
| Ravensmoor | RAY-venz-moor | Ray-vens-moor | ˈreɪvənzmʊər |
| Dunmarrow | dun-MA-roh | Dun-marrow | dʌnˈmæroʊ |
| Akane | a-KAH-neh | Ah-kah-neh | aˈkane |
| Apsara | UP-sa-ra | Up-sa-ra | ˈʌpsərə |
| Gyeongbok (Palace) | GYUNG-bok | Gyung-bok | ˈɡjʌŋbok |

## Dictionary file

`pronunciation.pls` beside this file holds the aliases above as a ready-made dictionary (PLS
format, `alias` rules). Upload it under Pronunciation dictionaries and attach it to your projects.
