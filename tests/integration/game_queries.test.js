import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import {
  findWeaponDefinition,
  gameCatalogs,
  getNextLevelXp,
} from '../../src/application/game/GameQueries.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

describe('game queries used by menus and HUD', () => {
  it('resolves the selected run, weapon and next-level target from the catalog', () => {
    const game = new GameEngine({ random: new RandomProviderImpl('game-queries') });
    const character = gameCatalogs.characters[0];
    const biome = gameCatalogs.biomes[0];
    game.startRun({ seed: 'game-queries', character: character.id, biome: biome.id });

    const [weapon] = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(weapon);
    const snapshot = game.snapshot();

    expect(snapshot.character.name).toBe(character.name);
    expect(snapshot.biome.name).toBe(biome.name);
    expect(findWeaponDefinition('particle')?.name).toBe('Particle');
    expect(findWeaponDefinition('missing')).toBeUndefined();
    expect(getNextLevelXp(game.progression.level)).toBeGreaterThan(game.progression.xp);
  });
});
