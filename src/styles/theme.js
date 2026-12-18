// Keep the stored IDs independent of the names shown in Settings.
function palette(id, name, chinese, { bg, card, text, subtext, border, primary, wash, dark = false }) {
  const jade = dark ? '#94CEB5' : '#25634F';
  return {
    id, name, chinese, bg, background: bg, card, text, subtext, border, primary, wash,
    onPrimary: dark ? '#181918' : '#FFFFFF',
    success: jade,
    successBg: dark ? '#203B33' : '#E5F0E9',
    error: dark ? '#FFAB98' : '#A33229',
    errorBg: dark ? '#442B29' : '#F9E9E4',
    gold: dark ? '#D8BC8E' : '#85622F',
    lock: subtext,
    quizBg: bg,
    optionBg: card,
    footer: wash,
    footerText: primary,
    learnBtn: primary,
    reviewBtn: jade,
    masterBtn: text,
    barStyle: dark ? 'light-content' : 'dark-content',
  };
}

export const COLORS = {
  light: palette('light', 'Xuan Paper', '宣纸', {
    bg: '#F7F4EE', card: '#FFFEFA', text: '#1F1E1C', subtext: '#68635C',
    border: '#D8D1C6', primary: '#B83B2E', wash: '#F6E8E2',
  }),
  blue: palette('blue', 'Celadon', '青瓷', {
    bg: '#EDF3F0', card: '#FCFEFB', text: '#192D2A', subtext: '#506763',
    border: '#C4D5CF', primary: '#25655F', wash: '#DCEBE5',
  }),
  green: palette('green', 'Bamboo', '竹', {
    bg: '#F1F3E9', card: '#FEFEF8', text: '#242B20', subtext: '#5A6452',
    border: '#CFD6C1', primary: '#496432', wash: '#E4ECD9',
  }),
  pink: palette('pink', 'Plum Blossom', '梅花', {
    bg: '#F8F0EF', card: '#FFFCFA', text: '#342228', subtext: '#755961',
    border: '#E1CDCE', primary: '#963956', wash: '#F4E2E6',
  }),
  purple: palette('purple', 'Wisteria', '紫藤', {
    bg: '#F2F0F5', card: '#FEFCFF', text: '#272331', subtext: '#655E73',
    border: '#D5CDDF', primary: '#694E81', wash: '#EAE3F0',
  }),
  yellow: palette('yellow', 'Amber', '琥珀', {
    bg: '#F8F2E5', card: '#FFFCF6', text: '#32271D', subtext: '#705F4C',
    border: '#E2D3B7', primary: '#89511B', wash: '#F3E6CF',
  }),
  dark: palette('dark', 'Ink Wash', '水墨', {
    bg: '#161719', card: '#222326', text: '#ECE8DF', subtext: '#B9B5AD',
    border: '#414144', primary: '#F19782', wash: '#402D2B', dark: true,
  }),
  black: palette('black', 'Night Ink', '墨夜', {
    bg: '#101312', card: '#1C211F', text: '#F1EFE6', subtext: '#ABB9B1',
    border: '#39443E', primary: '#A3CEB3', wash: '#273C32', dark: true,
  }),
  ocean: palette('ocean', 'Moon Lake', '月湖', {
    bg: '#141D24', card: '#1E2B34', text: '#E9EEEB', subtext: '#B2C2C9',
    border: '#394E5C', primary: '#9CCADB', wash: '#273F4C', dark: true,
  }),
};
