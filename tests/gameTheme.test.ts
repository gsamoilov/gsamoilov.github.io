import { describe, expect, it } from 'vitest';
import { themeForGame } from '../src/lib/theme';

describe('themeForGame', () => {
  it('matches the games the themes nod to', () => {
    expect(themeForGame('Cyberpunk 2077')).toBe('cyberpunk');
    expect(themeForGame('God of War')).toBe('ragnarok');
    expect(themeForGame('God of War Ragnarök')).toBe('ragnarok');
    expect(themeForGame('Hollow Knight: Silksong')).toBe('hollow');
    expect(themeForGame('The Elder Scrolls V: Skyrim Special Edition')).toBe('frostfell');
    expect(themeForGame('Red Dead Redemption 2')).toBe('western');
    expect(themeForGame('Terraria')).toBe('overworld');
  });
  it('leaves other games alone', () => {
    expect(themeForGame('Celeste Classic 2')).toBeNull();
    expect(themeForGame('Portal 2')).toBeNull();
    expect(themeForGame('Godot Engine')).toBeNull();
  });
});
