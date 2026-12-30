// ===== Glow – spis wszystkich ekranów: jedno miejsce dla wyszukiwarki i stron „All in…” =====
import { registerPage } from './core.js';
import { COL, tile, to, act, row, list, sec, note } from './ui.js';

const SKY = '#32ADE6', AMBER = '#F08C00', GOLD = '#F0AD00', PLUM = '#AF52DE';
// [nazwa, ikona, kolor, dokąd, słowa do wyszukiwania, opis]
const G = {
  money: ['All in Money', [
    ['Plan Ahead', [
      ['Cash Ahead', 'trend', COL.blue, to('forecast'), 'prognoza gotowka przyszlosc forecast month by month plan', 'Your cash for the next months'],
      ['Saved This Year', 'target', COL.green, to('year'), 'rok 2027 cel roku oszczednosci polrocze', 'Half-year and year goal'],
      ['Can I Buy It?', 'bag', COL.pink, act('buyNew'), 'czy kupic zakup kupno', 'Check a purchase before you pay'],
      ['Put Aside', 'in', COL.green, to('aside'), 'ile odlozyc oszczedzanie wyplata zainwestowac', 'How much is safe to save today'],
      ['Goals', 'flag', COL.orange, to('goals'), 'cele oszczednosci auto mieszkanie', 'What you are saving for'],
      ['One-Time Expenses', 'bolt', AMBER, to('oneoffs'), 'jednorazowe aparat', 'Big costs that are coming'],
      ['Waiting List', 'clock', AMBER, to('wishes'), 'lista zachcianek poczekaj', 'Things you want to think over'],
      ['Car', 'car', COL.blue, to('car'), 'auto samochod oc paliwo rata kredyt ile kosztuje', 'What a car costs each month'],
    ]],
    ['Look Back', [
      ['Month Overview', 'cal', COL.green, to('month'), 'miesiac podsumowanie przeglad', 'One month in detail'],
      ['Payments', 'card', COL.gray, to('payments'), 'wydatki platnosci historia transakcje', 'Everything you paid'],
      ['Reports', 'chart', COL.green, to('reports'), 'raporty statystyki', 'Any period, by category and shop'],
      ['Cash Flow', 'swap', COL.green, to('flow'), 'przeplywy bilans stopa oszczednosci na ile starczy poduszka runway', 'What stays after each month'],
      ['Worth a Look', 'alert', AMBER, to('odd'), 'nietypowe wydatki alerty', 'Payments that stand out'],
      ['No-Spend Days', 'cal', COL.green, to('quiet'), 'dni bez wydatkow', 'Days without any spending'],
      ['Rate Payments', 'star', GOLD, to('rateall'), 'ocen wydatki ocenianie', 'Was it worth it?'],
    ]],
    ['What You Have', [
      ['Accounts', 'bank', COL.gray, to('accounts'), 'konta saldo bank', 'Balance on every account'],
      ['Investments', 'trend', COL.blue, to('investments'), 'inwestycje xtb skiny', 'XTB and skins'],
      ['Net Worth', 'trend', COL.blue, to('networth'), 'majatek', 'Cash and investments together'],
      ['Money Owed', 'people', AMBER, to('owed'), 'dlugi kto wisi pozyczka oddac', 'Who owes whom'],
    ]],
    ['Set Up', [
      ['Limits', 'plan', COL.indigo, to('limits'), 'limity', 'How much for each category'],
      ['Budget', 'card', COL.green, to('budget'), 'budzet na dzis limity today', 'What is left today and this month'],
      ['Fixed Payments', 'lock', COL.gray, to('subscriptions'), 'subskrypcje subscriptions stale oplaty rachunki raty fryzjer dentysta prawie wydane almost spent', 'Bills and subscriptions'],
      ['Income', 'in', COL.green, to('income'), 'wyplata przychod godziny pensja', 'Pay from your hours and other income'],
      ['Trips', 'plane', SKY, to('trips'), 'wyjazdy podroz bilety intercity nocleg', 'Tickets, stays and spending on the way'],
      ['Categories', 'tag', COL.orange, to('categories'), 'kategorie', 'Names, icons and order'],
      ['Store Rules', 'bag', AMBER, to('rules'), 'reguly sklepy kategoria automatyczna', 'Which shop goes to which category'],
      ['Bank Statements', 'down', COL.green, to('statements'), 'wyciagi import csv', 'Add a file from your bank'],
    ]],
    ['Calculators', [
      ['Investing Calculator', 'chart', COL.indigo, to('calc', { k: 'grow' }), 'kalkulator procent skladany ike ikze belka inwestowanie', 'What monthly saving grows into'],
      ['Flat Calculator', 'house', COL.teal, to('calc', { k: 'flat' }), 'mieszkanie kredyt hipoteka rata wklad', 'Down payment, loan and monthly cost'],
    ]],
  ]],
  body: ['All in Body', [
    ['Every Day', [
      ['Skin Care', 'drop', SKY, to('skin'), 'pielegnacja cera twarz krem zel spf skincare poradnik rutyna', 'Steps for the morning and evening'],
      ['Habits', 'check', COL.green, to('habits'), 'nawyki', 'Small things you do every day'],
      ['Food', 'food', COL.orange, to('food'), 'jedzenie kalorie bialko posilek dieta makro woda', 'Calories and protein'],
      ['Mood', 'spark', COL.green, to('mood'), 'nastroj energia samopoczucie', 'What goes with good and bad days'],
    ]],
    ['Training', [
      ['Start a Workout', 'gym', COL.pink, to('train'), 'trening zapis serie zacznij przerwa stoper', 'Tick your sets, Glow counts the rest'],
      ['Workout Plan', 'list', COL.pink, to('routines'), 'plan treningowy fbw push pull legs', 'What you do on which day'],
      ['Records', 'star', GOLD, to('records'), 'rekordy zyciowki pr', 'Your best sets'],
      ['Sets per Muscle', 'body', COL.indigo, to('muscles'), 'partie miesnie objetosc serie', 'Is every muscle getting enough'],
      ['Plates and Max', 'scale', COL.gray, to('plates'), 'talerze sztanga 1rm maksymalny ciezar', 'What to put on the bar'],
    ]],
    ['Numbers', [
      ['Sleep', 'moon', COL.teal, to('sleep'), 'sen spanie', 'Hours, bedtime and sleep debt'],
      ['Weight', 'scale', COL.purple, to('weight'), 'waga', 'Trend from your scale'],
      ['Body Fat', 'scale', COL.orange, to('fat'), 'tluszcz', 'Trend from your scale'],
      ['Steps', 'walk', COL.orange, to('steps'), 'kroki', 'From your iPhone'],
      ['Gym', 'gym', COL.pink, to('gym'), 'silownia trening', 'Visits and workouts'],
      ['Measurements', 'body', COL.purple, to('measures'), 'wymiary obwod pas klatka', 'Waist, chest, arms'],
      ['Patterns', 'spark', COL.indigo, to('patterns'), 'zaleznosci', 'How sleep, work and mood connect'],
    ]],
    ['Photos', [
      ['Body Photos', 'camera', COL.gray, to('photos'), 'zdjecia sylwetka', 'One a month'],
      ['Face Photos', 'camera', COL.gray, to('skinphotos'), 'zdjecia twarzy cera', 'Day 1 and after 4, 8 and 12 weeks'],
    ]],
    ['Goals', [
      ['Body Goals', 'target', COL.purple, to('bodygoals'), 'cele ciala sen kroki kalorie bialko', 'Sleep, steps, workouts, weight'],
      ['Year Goals', 'flag', COL.blue, to('ygoals'), 'cele na rok postanowienia', 'What you want from this year'],
      ['Challenge', 'flag', COL.red, to('challenge'), 'wyzwanie 30 75 dni glow up', '30, 60 or 75 days with a few rules'],
      ['Days Without', 'shield', COL.green, to('without'), 'dni bez nalog fast food rzucam', 'For things you quit'],
    ]],
  ]],
  week: ['All in Calendar', [
    ['Work and Study', [
      ['Work', 'work', COL.indigo, to('work'), 'praca grafik dsc', 'Your schedule and expected pay'],
      ['Exams', 'cap', COL.purple, to('study'), 'egzamin egzaminy sesja kolokwium obrona praca inzynierska projekt nauka studia plan nauki deadline', 'Deadlines and a study plan'],
      ['Focus', 'clock', COL.purple, to('focus'), 'skupienie pomodoro timer nauka', 'A timer that adds to your study hours'],
    ]],
    ['Keep in Mind', [
      ['Tasks', 'check', COL.orange, to('tasks'), 'zadania', 'What is left to do'],
      ['Dates', 'gift', PLUM, to('dates'), 'urodziny gwarancja dowod paszport zwrot rocznica wazne daty', 'Birthdays, documents, warranties'],
    ]],
    ['Look Back', [
      ['Close the Day', 'moon', COL.indigo, to('close'), 'zamknij dzien wieczor podsumowanie nastroj', 'Half a minute in the evening'],
      ['Week Review', 'cal', COL.indigo, to('review'), 'przeglad tygodnia podsumowanie priorytety', 'Five minutes on Sunday'],
      ['Journal', 'book', COL.orange, to('journal'), 'dziennik pamietnik wpisy', 'One sentence a day'],
      ['Day by Day', 'chart', COL.teal, to('yearmap'), 'rok w kratkach mapa heatmap', 'The whole year in squares'],
    ]],
  ]],
};
// tylko w wyszukiwarce: rzeczy z ustawień
const MORE = [
  ['Notifications', 'bell', COL.red, to('push'), 'powiadomienia push iphone'], ['Messages', 'bell', COL.gray, to('inbox'), 'wiadomosci skrzynka od bota'], ['Data Sources', 'cloud', COL.blue, to('sources'), 'zrodla danych swiezosc'], ['Export', 'doc', COL.blue, to('export'), 'eksport kopia backup csv json'],
  ['Settings', 'gear', COL.gray, to('settings'), 'ustawienia'], ['What’s New', 'spark', COL.indigo, to('news'), 'nowosci'], ['Shortcuts', 'phone', COL.dark, to('keys'), 'skroty klawiatura'], ['Set New Limits', 'plan', COL.indigo, to('newlimits'), 'nowe limity propozycja'], ['Ready for the New Year', 'flag', COL.blue, to('ready'), 'start 2027 lista przygotowania'], ['Hide Amounts', 'shield', COL.gray, act('hideMoney'), 'ukryj kwoty prywatnosc'],
];
/** Lista dla wyszukiwarki. */
export const SCREENS = [...Object.values(G).flatMap(([, gs]) => gs.flatMap(([, l]) => l)), ...MORE];
/** Ostatni wiersz zakładki: wszystko, co do niej należy. */
export const allRow = (k) => list([row({ t: G[k][0], sub: G[k][1].map(([t]) => t).slice(0, 3).join(', '), lead: tile('list', COL.dark), attrs: to('tools', { k }) })]);
registerPage('tools', {
  title: ({ k }) => (G[k] || G.money)[0],
  render: ({ k }) => `${(G[k] || G.money)[1].map(([t, l]) => sec(t) + list(l.map(([n, ic, c, attrs, , s]) => row({ t: n, sub: s, lead: tile(ic, c), attrs, chev: true })))).join('')}${note('You can also find any of these in Search.')}`,
});
