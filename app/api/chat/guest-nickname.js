import { createHash } from 'node:crypto';

const descriptions = [
  '미친', '퇴근한', '삐진', '억울한', '춤추는', '배고픈', '길 잃은', '당황한',
  '졸고 있는', '야근하는', '뽀송한', '수상한', '방심한', '성급한', '급발진한', '멍때리는',
  '허둥대는', '토라진', '뒹구는', '울컥한', '눈치 보는', '겸손한', '신난', '비장한',
];

const characters = [
  '윈스턴', '해파리', '고라니', '주먹밥', '감자', '너구리', '불가사리', '오리',
  '선인장', '물만두', '비둘기', '붕어빵', '두더지', '잉어', '식빵', '펭귄',
  '고등어', '휴지통', '문어', '슬리퍼', '수달', '고구마', '두부', '물개',
];

export function guestNickname(guest) {
  const digest = createHash('sha256').update(guest).digest();
  const description = descriptions[digest[0] % descriptions.length];
  const character = characters[digest[1] % characters.length];
  const discriminator = digest.subarray(2, 4).toString('hex').toUpperCase();
  return `${description} ${character} #${discriminator}`;
}
