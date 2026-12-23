import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '../src/components/Kit';

const DUE = { visible: true, required: true, status: 'due', amount: 999, balance: 0, released: 0, spent: 0, spendStep: 300, releaseAmount: 200, maxReleases: 3, releasesDone: 0, releasesLeft: 3, nextReleaseIn: null, history: [] };
const PAID = { ...DUE, required: false, status: 'active', balance: 799, released: 200, spent: 350, releasesDone: 1, releasesLeft: 2, nextReleaseIn: 250, history: [{ id: 'm2', kind: 'auto', amount: 200, createdAt: '2026-12-20T10:00:00Z' }, { id: 'm1', kind: 'paid', amount: 999, createdAt: '2026-12-19T10:00:00Z' }] };

let mockDeposit = null;
const mockReload = async () => mockDeposit; // one function, as in the app: a new one each render would reload for ever
jest.mock('../src/navigation/DepositContext', () => ({ useDeposit: () => ({ deposit: mockDeposit, reload: mockReload, setDeposit: () => {} }) }));
jest.mock('../src/navigation/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', phone: '9811100001' } }) }));

const DepositScreen = require('../src/screens/DepositScreen').default;
const { api, setOnDepositRequired } = require('../src/api/client');

const textOf = tree => {
  const out = [];
  const walk = n => {
    if (n == null) return;
    if (typeof n === 'string' || typeof n === 'number') out.push(String(n));
    else if (Array.isArray(n)) n.forEach(walk);
    else walk(n.children);
  };
  walk(tree.toJSON());
  return out.join('');
};
const show = async deposit => {
  mockDeposit = deposit;
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <ToastProvider><NavigationContainer><DepositScreen /></NavigationContainer></ToastProvider>
      </SafeAreaProvider>,
    );
  });
  const text = textOf(tree);
  await ReactTestRenderer.act(async () => tree.unmount());
  return text;
};

test('a customer who owes it sees the amount, the rules and a Pay button', async () => {
  const t = await show(DUE);
  expect(t).toContain('Pay ₹999');
  expect(t).toContain('For every ₹300 you spend');
  expect(t).toContain('up to 3 times');
});
test('a paid deposit shows what is left, the next release and the history', async () => {
  const t = await show(PAID);
  expect(t).toContain('₹799');
  expect(t).toContain('Spend ₹250 more to get ₹200');
  expect(t).toContain('Moved to your wallet');
  expect(t).not.toContain('Pay ₹999');
});
test('nothing to pay', async () => expect(await show(null)).toContain('No deposit needed'));

test('any refused order opens the deposit page, other refusals do not', async () => {
  const opened = jest.fn();
  setOnDepositRequired(opened);
  const answer = body => { global.fetch = jest.fn(async () => ({ ok: false, status: 403, json: async () => body })); };
  answer({ success: false, message: 'Pay first', code: 'DEPOSIT_REQUIRED', details: { amount: 999 } });
  await expect(api('/taxi/rides', { method: 'POST', body: {} })).rejects.toThrow('Pay first');
  expect(opened).toHaveBeenCalledTimes(1);
  answer({ success: false, message: 'No', code: 'OTHER' });
  await expect(api('/taxi/rides', { method: 'POST', body: {} })).rejects.toThrow('No');
  expect(opened).toHaveBeenCalledTimes(1);
  setOnDepositRequired(null);
});
