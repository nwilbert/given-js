import { probe } from '../probe.ts';

interface Coins {
  amount: number;
}

type Insert = (coins: Coins) => void;

export const insert: Insert = ({ amount }: Coins): void => {
  probe`ts helper inserts ${amount}`;
};
