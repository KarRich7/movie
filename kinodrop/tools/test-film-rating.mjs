import assert from 'node:assert/strict';
import {test} from 'node:test';
import ratings from '../kinodrop-film-rating.js';

const setup = (initial = {}) => {
  const items = new Map(Object.entries(initial)), events = new EventTarget();
  const storage = {getItem:key => items.get(key) ?? null, setItem:(key,value) => items.set(key,value)};
  return {items, events, storage, create:id => ratings.create(id,{storage,events})};
};

test('guests cannot create, change or clear a stored rating', () => {
  const context = setup({'kinodrop-film-rating-10':'4.5'}), model = context.create('10');
  for (const auth of [undefined, 'false', 'invalid']) {
    if (auth !== undefined) context.items.set('kinodrop_logged_in',auth);
    assert.equal(model.signedIn,false);
    assert.equal(model.set(5),false);
    assert.equal(model.set(0),false);
    assert.equal(model.value,4.5);
    assert.equal(context.items.get(model.key),'4.5');
  }
});

test('poster and review subscribers observe the same committed half-star value', () => {
  const context = setup({kinodrop_logged_in:'true'}), model = context.create('10');
  const poster = [], review = [];
  model.subscribe(() => poster.push(model.value));
  model.subscribe(() => review.push(model.value));
  for (const value of [.5,3.5,5,0]) assert.equal(model.set(value),true);
  assert.deepEqual(poster,[.5,3.5,5,0]);
  assert.deepEqual(review,poster);
  assert.equal(context.items.get(model.key),'0');
});

test('reload restores an existing rating and keeps films independent', () => {
  const context = setup({kinodrop_logged_in:'true'});
  context.create('10').set(4.5);
  context.create('11').set(2);
  assert.equal(context.create('10').value,4.5);
  assert.equal(context.create('11').value,2);
  assert.equal(context.create('12').value,0);
});

test('invalid ratings and failed persistence do not change either control', () => {
  const context = setup({kinodrop_logged_in:'true'}), model = context.create('10');
  model.set(3);
  for (const value of [-1,.25,5.5,10,NaN,Infinity,null,'',true]) assert.equal(model.set(value),false);
  context.storage.setItem = () => { throw new Error('Storage blocked'); };
  let updates = 0; model.subscribe(() => updates++);
  assert.equal(model.set(4),false);
  assert.equal(model.value,3);
  assert.equal(updates,0);
});

test('logout and ratings from another tab refresh listeners and revoke writes', () => {
  const context = setup({kinodrop_logged_in:'true'}), model = context.create('10');
  let updates = 0; model.subscribe(() => updates++);
  context.items.set(model.key,'2.5');
  const change = key => { const event = new Event('storage'); event.key = key; context.events.dispatchEvent(event); };
  change(model.key);
  assert.equal(model.value,2.5);
  context.items.set('kinodrop_logged_in','false'); change('kinodrop_logged_in');
  assert.equal(model.signedIn,false);
  assert.equal(model.set(4),false);
  assert.equal(updates,2);
  model.destroy(); change(model.key);
  assert.equal(updates,2);
});

test('form reset can refresh the saved rating without clearing it', () => {
  const context = setup({kinodrop_logged_in:'true'}), model = context.create('10');
  model.set(4.5);
  let restored; model.subscribe(() => { restored = model.value; }); model.refresh();
  assert.equal(restored,4.5);
});

test('review author comes from the current profile with a demo-account fallback', () => {
  const context = setup(), model = context.create('10');
  assert.equal(model.profileName,'Пользователь');
  context.items.set('kinodrop-profile:v1',JSON.stringify({displayName:'  Мария  Иванова  '}));
  assert.equal(model.profileName,'Мария Иванова');
  context.items.set('kinodrop-profile:v1','invalid JSON');
  assert.equal(model.profileName,'Пользователь');
});

test('histogram and average keep five-star values and exact half-star filters', () => {
  const result = ratings.distribution([.5,4,4.5,4.5,5,null,10,''].map(rating => ({rating})));
  assert.deepEqual(result.values,[.5,1,1.5,2,2.5,3,3.5,4,4.5,5]);
  assert.deepEqual(result.counts,[1,0,0,0,0,0,0,1,2,1]);
  assert.equal(result.total,5);
  assert.equal(result.average,3.7);
  assert.equal(ratings.distribution([]).average,null);
});
