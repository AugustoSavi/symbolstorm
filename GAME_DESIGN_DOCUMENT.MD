# SYMBOLSTORM

## Game Design Document (GDD)

**Versão:** 1.0  
**Status:** Documento de definição do conceito  
**Gênero:** Action Roguelite / Horde Survival  
**Perspectiva:** Isométrica  
**Plataforma inicial:** Web / Desktop Browser  
**Tecnologias previstas:** HTML5, CSS3, JavaScript ES Modules, Canvas 2D  
**Arquitetura:** Domain-Driven Design, Clean Architecture e SOLID

---

# 1. VISÃO GERAL DO PROJETO

## 1.1. Conceito

Symbolstorm é um jogo de ação e sobrevivência inspirado em Vampire Survivors, no qual todo o universo é composto por caracteres.

O jogador controla uma entidade representada por um caractere ASCII ou por um único grapheme Unicode em um mundo isométrico, gerado proceduralmente, enfrentando hordas de inimigos que também podem ser representados por caracteres ASCII ou Unicode.

Personagens, inimigos, armas, projéteis, efeitos e elementos do cenário utilizam símbolos como elementos fundamentais de representação.

A principal característica do jogo é o sistema de peso dos caracteres (_Glyph Weight_).

Cada caractere possui propriedades que determinam sua força, resistência, velocidade e comportamento. A densidade visual do símbolo participa do cálculo de seu peso, tornando a representação visual parte integrante das mecânicas.

O objetivo é sobreviver a ondas crescentes de inimigos, coletar recursos, evoluir o personagem, desenvolver combinações de armas e enfrentar entidades cada vez mais poderosas.

## 1.2. Proposta de valor

O diferencial de Symbolstorm é transformar a própria linguagem visual do jogo em uma mecânica.

O caractere não é apenas uma representação gráfica de uma entidade. Ele possui propriedades físicas e influencia diretamente o comportamento da entidade no universo.

O jogador deve conseguir reconhecer visualmente a periculosidade de uma criatura e compreender que símbolos mais densos podem representar ameaças mais resistentes.

## 1.3. Pilares fundamentais

1. **Everything is a Glyph:** todos os elementos do universo são representados por caracteres.
2. **Weight is Power:** o peso dos caracteres influencia seus atributos e comportamentos.
3. **Procedural World:** cada partida apresenta um mundo gerado proceduralmente.
4. **Glyph Evolution:** personagens e armas podem evoluir.
5. **Survival and Adaptation:** sobreviver exige adaptação constante às ameaças e aos recursos disponíveis.
6. **Build Diversity:** diferentes combinações de armas e atributos permitem estilos de jogo distintos.

---

# 2. IDENTIDADE VISUAL

## 2.1. Estilo gráfico

O jogo utiliza uma estética de glifos coloridos, tanto ASCII quanto Unicode.

A interface deve apresentar fundo predominantemente escuro, caracteres monoespaçados, contraste elevado e cores que ajudem a identificar entidades, ameaças e elementos interativos.

O objetivo é combinar a estética de terminais com a experiência visual de jogos modernos. Símbolos Unicode são normalizados como um único grapheme, com largura de célula explícita (1 ou 2 células) e fallback de fonte que preserve o alinhamento da grade. O peso de jogo nunca é derivado do code point do símbolo.

## 2.2. Representação dos elementos

Todos os elementos do mundo devem utilizar caracteres como representação visual principal.

| Elemento              | Representação inicial |
| --------------------- | --------------------- |
| Jogador               | @                     |
| Inimigo básico        | .                     |
| Inimigo rápido        | ,                     |
| Inimigo intermediário | +                     |
| Inimigo resistente    | #                     |
| Inimigo mágico        | *                     |
| Inimigo elite         | %                     |
| Boss                  | &                     |
| Experiência           | +                     |
| Ouro                  | $                     |
| Energia               | o                     |
| Projétil              | -                     |
| Área de dano          | ~                     |

Os símbolos são identificadores visuais iniciais e poderão ser reutilizados em diferentes contextos, desde que suas cores e comportamentos permitam distinguir suas funções.

## 2.3. Sistema de cores

| Cor      | Significado                  |
| -------- | ---------------------------- |
| Verde    | Vida, natureza e regeneração |
| Vermelho | Dano, perigo e agressividade |
| Amarelo  | Experiência e recompensas    |
| Azul     | Energia e habilidades        |
| Roxo     | Corrupção e magia            |
| Branco   | Entidades neutras            |
| Ciano    | Tecnologia e velocidade      |
| Laranja  | Fogo e calor                 |

As cores também podem representar variações elementais de uma mesma entidade.

Exemplo:

- `#` vermelho: criatura pesada com afinidade de fogo.
- `#` azul: criatura pesada com afinidade de gelo.
- `#` roxo: criatura pesada corrompida.

## 2.4. Tipografia

A renderização deve utilizar uma fonte monoespaçada.

Todos os caracteres devem possuir dimensões consistentes para evitar desalinhamento da grade e problemas na projeção isométrica.

Fontes possíveis:

- JetBrains Mono.
- IBM Plex Mono.
- Fira Code.
- Cascadia Mono.

Ligaduras tipográficas devem ser desativadas na renderização do jogo.

## 2.5. Efeitos visuais

O jogo poderá utilizar:

- Animações de caracteres.
- Mudanças de cor durante ataques.
- Partículas formadas por símbolos.
- Efeitos de explosão.
- Rastros de movimento.
- Efeitos de corrupção.
- Pulsação de caracteres.
- Iluminação e sombras estilizadas.
- Desaparecimento gradual de entidades.

Os efeitos devem preservar a identidade ASCII do jogo.

---

# 3. VISÃO DO GAMEPLAY

## 3.1. Perspectiva

O jogo utiliza perspectiva isométrica.

O mundo é organizado em coordenadas lógicas bidimensionais, mas sua representação visual utiliza projeção isométrica.

O jogador possui movimentação livre, sem necessidade de deslocamento célula por célula.

## 3.2. Controles

| Entrada | Ação                     |
| ------- | ------------------------ |
| W       | Movimentar para cima     |
| A       | Movimentar para esquerda |
| S       | Movimentar para baixo    |
| D       | Movimentar para direita  |
| Shift   | Dash                     |
| Space   | Habilidade especial      |
| E       | Interação                |
| Esc     | Pausar                   |
| Mouse   | Interação com menus      |

A movimentação deve ser independente da taxa de renderização.

## 3.3. Loop principal

O ciclo principal de gameplay consiste em:

1. Iniciar uma partida.
2. Gerar proceduralmente o mapa.
3. Explorar o ambiente.
4. Encontrar e combater inimigos.
5. Coletar experiência e recursos.
6. Evoluir armas e atributos.
7. Sobreviver ao aumento de dificuldade.
8. Enfrentar inimigos especiais e bosses.
9. Completar a partida ou morrer.
10. Receber recompensas permanentes.
11. Iniciar uma nova partida.

## 3.4. Estrutura temporal

A duração inicial planejada para uma partida é de aproximadamente 20 minutos.

| Período   | Estágio  | Característica                  |
| --------- | -------- | ------------------------------- |
| 0–4 min   | Survival | Introdução e coleta de recursos |
| 4–8 min   | Growth   | Evolução do personagem          |
| 8–12 min  | Pressure | Aumento das ameaças             |
| 12–16 min | Chaos    | Hordas e eventos especiais      |
| 16–20 min | Boss     | Encontro final                  |

Esses tempos são parâmetros iniciais de balanceamento, não limitações técnicas do sistema.

---

# 4. SISTEMA DE GLYPHS

## 4.1. Definição

Um Glyph representa qualquer caractere utilizado pelo jogo como entidade, objeto, arma, projétil ou elemento visual.

Cada Glyph possui uma identidade e um conjunto de propriedades.

O sistema de Glyphs é uma das principais regras de domínio do projeto.

## 4.2. Propriedades

Um Glyph deve possuir:

- Símbolo.
- Peso base.
- Densidade visual.
- Modificadores.
- Categoria.
- Afinidade elemental opcional.
- Raridade opcional.

## 4.3. Sistema de peso

O peso final é calculado utilizando três componentes:

**Fórmula:**

W = B + D + M

Onde:

- W: peso final.
- B: peso base.
- D: densidade visual.
- M: modificadores.

O peso base é definido pelo jogo.

A densidade visual representa a complexidade ou preenchimento visual do caractere.

Os modificadores podem representar raridade, corrupção, evolução ou efeitos temporários.

## 4.4. Tabela inicial de densidade

| Caractere | Densidade |
| --------- | --------: |
| .         |         1 |
| ,         |         2 |
| :         |         3 |
| ;         |         4 |
| +         |         5 |
| =         |         6 |
| #         |         8 |
| %         |         9 |
| @         |        10 |

Os valores são uma tabela inicial de design. Não devem ser obtidos diretamente pelo código decimal do caractere.

A densidade visual deve ser configurável para permitir balanceamento.

## 4.5. Influência do peso

O peso influencia os seguintes atributos:

| Atributo             | Influência                     |
| -------------------- | ------------------------------ |
| Health               | Maior peso aumenta resistência |
| Damage               | Maior peso aumenta dano        |
| Speed                | Maior peso reduz velocidade    |
| Knockback Resistance | Maior peso aumenta resistência |
| Collision Impact     | Maior peso aumenta impacto     |
| XP Reward            | Maior peso aumenta recompensa  |

## 4.6. Fórmulas iniciais

Vida:

HP = HP_base × (1 + 0,25 × W)

Dano:

Damage = Damage_base × (1 + 0,15 × W)

Velocidade:

Speed = Speed_base / (1 + 0,08 × W)

As fórmulas devem ser submetidas a testes de balanceamento.

Regras adicionais:

- O peso nunca poderá ser negativo.
- Os atributos calculados devem respeitar limites configuráveis.
- Modificadores temporários devem possuir duração.
- O cálculo deve ser determinístico.
- A densidade visual não poderá alterar atributos diretamente sem passar pelas regras do domínio.

## 4.7. Peso não representa poder absoluto

Um inimigo leve pode ser perigoso por sua velocidade, comportamento ou quantidade.

Um inimigo pesado pode ser lento, resistente e previsível.

O sistema deve permitir diferentes estratégias de combate.

---

# 5. SISTEMA DE PERSONAGENS

## 5.1. Jogador

O personagem inicial será representado pelo caractere `@`.

O jogador possui:

- Health.
- Damage.
- Speed.
- Weight.
- Experience.
- Level.
- Weapons.
- Passive Abilities.
- Special Ability.

## 5.2. Evolução

O personagem poderá evoluir durante a partida.

A evolução poderá modificar:

- Atributos.
- Peso.
- Aparência.
- Resistência.
- Habilidades.
- Comportamento de combate.

A aparência inicial será `@`, mas o sistema deverá permitir evolução visual futura.

## 5.3. Absorção de Glyphs

Inimigos derrotados podem liberar fragmentos de seus caracteres.

O jogador poderá coletar esses fragmentos para modificar seu próprio peso ou desbloquear melhorias.

A absorção poderá apresentar consequências positivas e negativas.

Exemplo:

| Modificação          | Resultado                                |
| -------------------- | ---------------------------------------- |
| Aumento de peso      | Mais resistência                         |
| Aumento de densidade | Maior poder                              |
| Redução de peso      | Mais velocidade                          |
| Corrupção            | Novas habilidades com efeitos colaterais |

A absorção não deve permitir crescimento ilimitado sem consequências.

---

# 6. SISTEMA DE INIMIGOS

## 6.1. Definição

Inimigos são entidades controladas pela inteligência artificial do jogo.

Cada inimigo possui um Glyph, atributos, comportamento e regras de combate.

## 6.2. Arquétipos

| Arquétipo | Glyph | Característica       |
| --------- | ----- | -------------------- |
| Swarm     | .     | Ataca em grupo       |
| Runner    | ,     | Alta velocidade      |
| Tank      | #     | Alta resistência     |
| Shooter   | *     | Ataque à distância   |
| Corruptor | %     | Modifica entidades   |
| Elite     | &     | Atributos superiores |
| Boss      | @     | Mecânicas especiais  |

## 6.3. Comportamentos

### Swarm

- Procura o jogador.
- Prioriza aproximação.
- Atua em grupos.
- Possui pouca resistência individual.

### Runner

- Possui velocidade elevada.
- Procura alcançar rapidamente o jogador.
- Pode realizar investidas.

### Tank

- Possui elevada resistência.
- Apresenta movimentação lenta.
- Possui alta resistência a knockback.

### Shooter

- Mantém distância do jogador.
- Dispara projéteis.
- Tenta evitar aproximações.

### Corruptor

- Modifica inimigos próximos.
- Pode aumentar o peso de outras entidades.
- Pode aplicar efeitos negativos ao jogador.

### Elite

- Possui atributos superiores.
- Pode apresentar habilidades especiais.
- Concede recompensas diferenciadas.

## 6.4. Inteligência coletiva

Inimigos poderão interagir entre si.

Exemplos:

- Um inimigo pesado pode comandar criaturas leves.
- Um absorvedor pode consumir inimigos próximos.
- Um corruptor pode fortalecer uma região.
- Um inimigo especial pode dividir-se em entidades menores.

Esses comportamentos deverão ser implementados de forma independente dos atributos básicos.

---

# 7. SISTEMA DE COMBATE

## 7.1. Modelo de combate

O combate é predominantemente automático.

O jogador controla a movimentação e o posicionamento.

As armas executam ataques de acordo com suas regras e condições.

## 7.2. Categorias de armas

### Projectile Weapons

Disparam caracteres contra inimigos.

Exemplos:

- `.`
- `-`
- `*`

### Melee Weapons

Atacam inimigos próximos.

Exemplos:

- `/`
- `\`
- `X`

### Area Weapons

Criam áreas de dano ou efeitos.

Exemplos:

- `~`
- `*`
- `#`

### Support Weapons

Fornecem proteção, cura ou suporte.

Exemplos:

- `+`
- `o`
- `@`

## 7.3. Catálogo inicial

| Arma      | Função              |
| --------- | ------------------- |
| Particle  | Projétil rápido     |
| Blade     | Corte horizontal    |
| Slash     | Corte diagonal      |
| Star      | Ataque radial       |
| Wave      | Onda de energia     |
| Fortress  | Barreira defensiva  |
| Magnet    | Atrai experiência   |
| Corruptor | Enfraquece inimigos |

## 7.4. Peso das armas

O peso das armas influencia:

- Dano.
- Velocidade de ataque.
- Velocidade do projétil.
- Knockback.
- Área de efeito.
- Consumo de energia.

Armas leves tendem a atacar mais rapidamente.

Armas pesadas tendem a apresentar maior impacto, mas menor frequência de ataque.

A relação entre peso e frequência de ataque deverá ser configurável por categoria de arma.

---

# 8. GLYPH FUSION

## 8.1. Definição

Glyph Fusion é o sistema de combinação de armas.

O jogador poderá combinar duas ou mais armas para gerar uma arma evoluída.

## 8.2. Combinações iniciais

| Armas de origem | Resultado |
| --------------- | --------- |
| . + .           | ...       |
| / + \           | X         |
| - + \|          | +         |
| + + #           | @         |
| * + ~           | &         |

Essas combinações são exemplos de design e deverão ser avaliadas individualmente.

## 8.3. Regras

- Uma fusão exige os componentes necessários.
- A fusão consome os componentes utilizados, salvo regra específica.
- A arma resultante possui propriedades próprias.
- A arma resultante pode apresentar comportamento diferente das armas originais.
- Combinações especiais poderão exigir itens ou desbloqueios.
- O sistema deverá impedir combinações inválidas.

## 8.4. Tipos de evolução

**Upgrade:** aumenta atributos de uma arma.

**Fusion:** combina armas e gera uma nova entidade de combate.

---

# 9. SISTEMA DE PROGRESSÃO

## 9.1. Experiência

Inimigos derrotados concedem experiência.

A quantidade de experiência é influenciada pelo peso e pela categoria do inimigo.

O jogador coleta experiência no cenário.

Ao atingir a quantidade necessária, sobe de nível.

## 9.2. Level-up

Quando o jogador sobe de nível:

1. O jogo interrompe temporariamente o gameplay.
2. São apresentadas três opções.
3. O jogador seleciona uma melhoria.
4. A melhoria é aplicada.
5. O gameplay é retomado.

## 9.3. Categorias de melhorias

- Weapon Upgrade.
- Character Attributes.
- Defensive Abilities.
- Offensive Abilities.
- Movement.
- Glyph Weight.
- Glyph Density.
- Special Abilities.

## 9.4. Limites iniciais

A configuração inicial prevê:

- Até seis armas.
- Até seis habilidades passivas.

Esses limites poderão ser modificados por upgrades especiais.

## 9.5. Progressão permanente

O jogador poderá desbloquear recursos entre partidas.

Recursos previstos:

| Recurso           | Utilização                        |
| ----------------- | --------------------------------- |
| Glyph Fragments   | Evolução permanente e personagens |
| Data Cores        | Desbloqueio de personagens        |
| Corrupted Essence | Armas especiais                   |
| Gold              | Desbloqueio dos círculos/mapas    |

Desbloqueáveis:

- Personagens.
- Armas.
- Fusões.
- Mapas (círculos).
- Modificadores.
- Níveis de dificuldade.

---

# 10. SISTEMA DE MUNDO PROCEDURAL

## 10.1. Definição

Cada partida gera um mundo utilizando uma seed para um dos nove círculos inspirados na _Divina Comédia_; cada círculo é um mapa completo e independente.

A seed determina os elementos estruturais e a distribuição dos recursos e entidades.

A mesma seed, com a mesma versão das regras e configurações, deve produzir o mesmo mundo inicial.

## 10.2. Pipeline de geração

1. Inicialização da seed.
2. Seleção do círculo/mapa.
3. Geração do terreno.
4. Distribuição de obstáculos.
5. Distribuição de recursos.
6. Definição de regiões de spawn.
7. Posicionamento de inimigos.
8. Configuração de eventos.
9. Validação de acessibilidade.
10. Disponibilização do mundo.

## 10.3. Mapas: os nove círculos da Divina Comédia

Os mapas são inspirados nos nove círculos do Inferno de Dante Alighieri, na _Divina Comédia_. Cada círculo é um mapa completo e independente de partida, não uma fase de uma campanha única. A ordem de desbloqueio é invertida: o jogador começa no círculo mais profundo (9) e sobe em direção ao Limbo (1).

- **9 — Treachery (Cocytus):** lago congelado, água escorregadia, prisões de cristal e paredes de gelo. Mapa inicial gratuito.
- **8 — Fraud (Malebolge):** portais falsos, paredes e rochas de pedra.
- **7 — Violence (Phlegethon):** sangue fervente, lava, água e rocha queimada.
- **6 — Heresy (Dis):** túmulos flamejantes, lava, pedra e paredes.
- **5 — Anger (Styx):** pântano, água lenta, árvores afogadas e espíritos corrompidos.
- **4 — Greed:** cofres de cristal, rocha e pedra pesada.
- **3 — Gluttony:** lama encharcada de chuva, árvores e enxames.
- **2 — Lust:** terreno aberto e ventoso, árvores espalhadas e corredores velozes.
- **1 — Limbo:** portal final com portais, cristais e a subida em direção à superfície.

Os círculos 8 a 1 são comprados com ouro persistente coletado nas partidas. Cada mapa possui paleta, pesos de terreno e geração procedural determinística por seed; água reduz a velocidade, lava causa dano periódico, portais conectam destinos e cristais restauram energia.

## 10.4. Eventos procedurais

### Glyph Storm

Uma chuva de caracteres atinge regiões do mapa.

### Corruption Wave

Inimigos recebem modificadores temporários.

### Mass Invasion

Uma grande quantidade de inimigos leves aparece.

### Heavy Spawn

Um inimigo excepcionalmente pesado surge.

### Data Collapse

Partes do terreno desaparecem ou se tornam inacessíveis.

## 10.5. Requisitos de geração

- Evitar posicionar o jogador em locais inacessíveis.
- Garantir caminhos navegáveis.
- Evitar sobreposição inicial de entidades.
- Respeitar limites de densidade de inimigos.
- Considerar a dificuldade atual da partida.
- Permitir reprodução através de seeds.
- Garantir que obstáculos não bloqueiem permanentemente o progresso.

---

# 11. SISTEMA DE MAPA E MOVIMENTAÇÃO

## 11.1. Coordenadas

O mundo utiliza coordenadas lógicas bidimensionais.

A projeção isométrica converte as coordenadas para posições de tela.

screenX = (x - y) × tileWidth / 2

screenY = (x + y) × tileHeight / 2

## 11.2. Movimentação

O jogador possui movimentação livre.

A grade lógica é utilizada para:

- Colisões.
- Terreno.
- Distribuição de entidades.
- Navegação.
- Geração procedural.

## 11.3. Obstáculos

| Elemento | Comportamento                    |
| -------- | -------------------------------- |
| Paredes  | Bloqueiam movimento              |
| Árvores  | Podem bloquear movimento e visão |
| Pedras   | Bloqueiam projéteis              |
| Água     | Reduz velocidade                 |
| Lava     | Causa dano periódico             |
| Portais  | Transportam entidades            |
| Cristais | Fornecem energia                 |

## 11.4. Destruição

Alguns elementos do cenário poderão ser destruídos.

A capacidade de destruição dependerá do peso, dano e propriedades da arma utilizada.

---

# 12. SISTEMA DE BOSSES

## 12.1. Definição

Bosses são entidades especiais que possuem mecânicas próprias.

Não devem ser tratados apenas como inimigos com maior quantidade de HP.

## 12.2. Bosses iniciais

### The Compiler

Glyph: #

Círculo/Mapa: Círculo 8 — Fraud (Malebolge).

Características:

- Constrói paredes.
- Modifica a arena.
- Bloqueia rotas.
- Utiliza estruturas como ataques.

### The Corruptor

Glyph: %

Círculo/Mapa: Círculo 6 — Heresy (Dis).

Características:

- Corrompe entidades.
- Modifica armas.
- Cria regiões perigosas.
- Aplica modificadores.

### The Origin

Glyph: @

Círculo/Mapa: Círculo 1 — Limbo.

Características:

- Modifica o peso do jogador.
- Altera propriedades da arena.
- Cria entidades derivadas.
- Possui múltiplas fases de combate.

## 12.3. Regras dos bosses

- Possuem fases de combate.
- Devem apresentar sinais visuais antes de ataques importantes.
- Possuem mecânicas próprias.
- Concedem recompensas especiais.
- Devem ser resistentes a estratégias que eliminariam instantaneamente inimigos comuns.

---

# 13. HUD E INTERFACE

## 13.1. Informações principais

A interface durante o gameplay deve apresentar:

- Health.
- Experience.
- Level.
- Time.
- Kills.
- Weight.
- Damage.
- Speed.
- Armas equipadas.
- Habilidades passivas.

## 13.2. Exemplo de HUD

```text
+--------------------------------------------------+
| SYMBOLSTORM                      LEVEL 08     |
|                                                  |
| HP:  [##########......] 72%                      |
| XP:  [############....] 80%                      |
|                                                  |
| PLAYER: @                 WEIGHT: 18             |
| DAMAGE: 25                SPEED: 8               |
|                                                  |
| WEAPONS: * / # ~ +                              |
|                                                  |
| KILLS: 248                 TIME: 12:45           |
+--------------------------------------------------+
```

## 13.3. Telas

- Main Menu.
- Character Selection.
- World Selection.
- Gameplay.
- Level Up.
- Pause.
- Game Over.
- Results.
- Permanent Progression.
- Settings.

---

# 14. ARQUITETURA CONCEITUAL

## 14.1. Tecnologias

| Tecnologia            | Responsabilidade              |
| --------------------- | ----------------------------- |
| HTML5                 | Estrutura da aplicação        |
| CSS3                  | Interface e menus             |
| JavaScript ES Modules | Lógica                        |
| Canvas 2D             | Renderização                  |
| Vite                  | Build e desenvolvimento       |
| Vitest                | Testes unitários e integração |
| Playwright            | Testes end-to-end             |
| ESLint                | Análise estática              |
| Prettier              | Formatação                    |

## 14.2. Princípios arquiteturais

O projeto deverá seguir:

- Domain-Driven Design.
- Clean Architecture.
- SOLID.
- Separation of Concerns.
- Dependency Inversion.
- Modular Design.

## 14.3. Camadas

### Domain

Contém regras de negócio e entidades.

Não depende de navegador, Canvas ou bibliotecas externas.

### Application

Contém casos de uso e orquestração.

Coordena as operações do domínio.

### Infrastructure

Contém implementações técnicas.

Exemplos:

- Random Provider.
- Storage.
- Browser APIs.
- Persistência.
- Audio Adapter.

### Presentation

Responsável pela interface e renderização.

Exemplos:

- Canvas Renderer.
- Isometric Renderer.
- Glyph Renderer.
- Input Handler.
- HUD.

## 14.4. Bounded Contexts

| Contexto           | Responsabilidade                      |
| ------------------ | ------------------------------------- |
| Glyph System       | Identidade, peso e densidade          |
| Character System   | Jogador e inimigos                    |
| Combat System      | Dano e colisões                       |
| Weapon System      | Armas e fusões                        |
| World System       | Mapas (círculos) e geração procedural |
| Progression System | XP e evolução                         |

## 14.5. Organização inicial

```text
src/
├── domain/
│   ├── glyph/
│   ├── character/
│   ├── combat/
│   ├── weapon/
│   ├── world/
│   └── progression/
│
├── application/
│   ├── game/
│   ├── combat/
│   ├── progression/
│   └── ports/
│
├── infrastructure/
│   ├── random/
│   ├── storage/
│   └── browser/
│
├── presentation/
│   ├── renderer/
│   ├── input/
│   ├── hud/
│   └── screens/
│
└── main.js
```

---

# 15. GAME LOOP

O jogo deverá utilizar um loop separado em atualização e renderização.

## 15.1. Update

Responsável por:

- Atualizar o jogador.
- Atualizar inimigos.
- Atualizar armas.
- Atualizar projéteis.
- Processar colisões.
- Resolver combate.
- Atualizar efeitos.
- Processar eventos.
- Atualizar progressão.

## 15.2. Render

Responsável por:

- Renderizar terreno.
- Renderizar obstáculos.
- Renderizar entidades.
- Renderizar armas.
- Renderizar projéteis.
- Renderizar efeitos.
- Renderizar interface visual do mundo.

## 15.3. Performance

Requisitos previstos:

- Timestep fixo de atualização.
- Renderização independente.
- Interpolação de movimento.
- Culling de objetos fora da tela.
- Spatial partitioning.
- Object pooling.
- Controle de densidade de entidades.

A meta inicial de desempenho é 60 FPS em dispositivos desktop compatíveis.

---

# 16. TESTES AUTOMATIZADOS

## 16.1. Unit Tests

Utilizar Vitest.

Testar:

- Cálculo de peso.
- Densidade.
- Cálculo de atributos.
- Dano.
- Resistência.
- Evolução.
- Fusões.
- Regras de progressão.

## 16.2. Integration Tests

Testar:

- Combate entre personagens.
- Morte de inimigos.
- Geração de experiência.
- Level-up.
- Aplicação de melhorias.
- Fusões de armas.
- Geração procedural.
- Interação entre sistemas.

## 16.3. End-to-End Tests

Utilizar Playwright.

Testar:

- Inicialização do jogo.
- Movimentação.
- Combate.
- Coleta de recursos.
- Level-up.
- Pausa.
- Game Over.
- Reinício.

## 16.4. Testes determinísticos

Toda aleatoriedade deve passar por uma abstração de geração pseudoaleatória com seed.

Uma partida com a mesma seed, versão e configuração deverá ser reproduzível.

## 16.5. Cobertura

Meta inicial:

- Pelo menos 80% de cobertura nas regras do domínio.
- Cobertura das regras críticas de combate.
- Testes determinísticos para geração procedural.
- Testes de integração dos principais casos de uso.

A cobertura não deverá ser utilizada isoladamente como indicador de qualidade.

---

# 17. QUALIDADE DE CÓDIGO

Regras obrigatórias:

1. Evitar funções com múltiplas responsabilidades.
2. Evitar classes responsáveis por vários contextos.
3. Evitar dependências diretas entre domínio e infraestrutura.
4. Evitar lógica de domínio no Renderer.
5. Evitar acesso direto ao DOM pelo domínio.
6. Utilizar injeção de dependências quando necessária.
7. Preferir composição a hierarquias profundas.
8. Utilizar nomes que representem conceitos do domínio.
9. Manter regras de negócio testáveis.
10. Evitar abstrações sem necessidade real.

O projeto deverá utilizar JavaScript com JSDoc e verificação estática de tipos através de `checkJs`, podendo evoluir para TypeScript futuramente.

---

# 18. ESCOPO DO MVP

A primeira versão jogável deverá validar as mecânicas fundamentais.

## 18.1. Funcionalidades obrigatórias

- Renderização ASCII colorida.
- Câmera isométrica.
- Movimentação livre.
- Personagem `@`.
- Sistema de HP.
- Sistema de peso.
- Cinco tipos de inimigos.
- Inteligência artificial básica.
- Três armas.
- Ataques automáticos.
- Sistema de colisão.
- Sistema de XP.
- Level-up.
- Arena procedural.
- Uma batalha contra boss.
- Sistema de Game Over.

## 18.2. Fora do MVP

- Multiplayer.
- Cooperação online.
- Ranking global.
- Campanha narrativa extensa.
- Editor de mapas.
- Modificações criadas pela comunidade.
- Sistema avançado de crafting.
- Grande quantidade de personagens.
- Sistema completo de desbloqueios.

Essas funcionalidades poderão ser consideradas em versões posteriores.

---

# 19. ROADMAP

## Fase 01 — Foundation

Objetivo: estabelecer a estrutura técnica.

Entregas:

- Configuração Vite.
- Estrutura de diretórios.
- Configuração Vitest.
- Configuração ESLint.
- Configuração Playwright.
- Primeiros modelos de domínio.
- Primeiro teste automatizado.

## Fase 02 — Rendering Engine

Objetivo: criar a representação visual do mundo.

Entregas:

- Canvas.
- Renderização de caracteres.
- Cores.
- Grid lógico.
- Projeção isométrica.
- Câmera.
- Movimentação.

## Fase 03 — Combat Engine

Objetivo: implementar o combate.

Entregas:

- Player.
- Enemies.
- Collision.
- Damage.
- Weapons.
- Projectiles.
- Enemy AI.

## Fase 04 — Glyph Physics

Objetivo: implementar o diferencial do jogo.

Entregas:

- Glyph Weight.
- Glyph Density.
- Character Stats.
- Weapon Weight.
- Glyph Absorption.
- Evolution.

## Fase 05 — Procedural World

Objetivo: criar mapas e encontros variados.

Entregas:

- Seeded Random.
- Terrain Generation.
- Circle maps (nove círculos inspirados na _Divina Comédia_).
- Obstacles.
- Enemy Spawning.
- Events.

## Fase 06 — Progression

Objetivo: construir o loop completo.

Entregas:

- Experience.
- Level-up.
- Upgrades.
- Weapon Fusion.
- Passive Abilities.
- Bosses.

## Fase 07 — Polish

Objetivo: melhorar a experiência.

Entregas:

- Efeitos visuais.
- HUD.
- Menus.
- Balanceamento.
- Performance.
- Testes E2E.
- Build de produção.

---

# 20. CRITÉRIOS DE ACEITAÇÃO DO JOGO

O MVP será considerado funcional quando:

1. O jogador conseguir iniciar uma partida.
2. O mapa for gerado a partir de uma seed.
3. O personagem conseguir se movimentar livremente.
4. O cenário for apresentado em perspectiva isométrica.
5. Os personagens e inimigos forem representados por caracteres.
6. Os inimigos apresentarem atributos influenciados pelo peso.
7. O combate automático funcionar.
8. As armas causarem dano e respeitarem seus intervalos de ataque.
9. Os inimigos derrotados concederem experiência.
10. O jogador conseguir subir de nível.
11. Os upgrades modificarem os atributos corretamente.
12. A partida puder ser finalizada.
13. O jogo puder ser reiniciado.
14. As principais regras de domínio possuírem testes automatizados.
15. Uma mesma seed reproduzir a mesma configuração inicial do mundo.

---

# 21. DECISÕES DE DESIGN E PONTOS PENDENTES

Para manter a evolução do projeto organizada, as decisões são divididas em três categorias.

## 21.1. Definições estabelecidas

- O jogo será inspirado em Vampire Survivors.
- O universo será construído com caracteres.
- Personagens e inimigos serão representados por caracteres.
- Armas também serão representadas por caracteres.
- A visão será isométrica.
- A movimentação será livre.
- O visual será colorido.
- O peso dos caracteres influenciará a força das entidades.
- O peso será híbrido, utilizando peso base, densidade visual e modificadores.
- Os mapas serão procedurais.
- O projeto utilizará HTML, CSS e JavaScript.
- A arquitetura seguirá DDD e Clean Architecture.
- O projeto possuirá testes automatizados.

## 21.2. Propostas adotadas como baseline

- Canvas 2D para renderização.
- Vite para desenvolvimento.
- Vitest para testes unitários e de integração.
- Playwright para testes E2E.
- Seeded PRNG para aleatoriedade.
- Partidas de aproximadamente 20 minutos.
- Até seis armas e seis habilidades passivas inicialmente.
- Nove mapas iniciais, inspirados nos nove círculos do Inferno da _Divina Comédia_ de Dante, com desbloqueio por ouro persistente.
- Cinco arquétipos básicos de inimigos, com variantes Elite e Boss.
- Catálogos mistos de glifos ASCII e Unicode de grapheme único, com peso e densidade explícitos por entrada.
- Sistema de fusão de armas.
- Sistema de absorção de Glyphs.

Essas definições são propostas iniciais e poderão ser ajustadas durante os protótipos.

## 21.3. Decisões ainda abertas

- Representações visuais compostas por múltiplos glifos/caracteres além do modelo atual de um grapheme por glifo.
- Cobertura final de símbolos Unicode e escolha definitiva de fontes de fallback.
- Evolução visual definitiva do personagem.
- Sistema definitivo de raridade.
- Economia e balanceamento de recursos, incluindo preços dos mapas e custos de desbloqueio.
- Quantidade final de mapas, personagens e inimigos.
- Multiplayer e funcionalidades online.
- Direção narrativa e história do universo além da inspiração nos círculos da _Divina Comédia_.

---

# 22. VISÃO DE LONGO PRAZO

Symbolstorm deverá evoluir para um roguelite com grande variedade de combinações, entidades, armas e ambientes.

O objetivo não é apenas reproduzir a estética ASCII, mas criar um sistema onde os próprios caracteres possuam propriedades que influenciem a experiência de jogo.

A profundidade deverá surgir da interação entre:

- Peso.
- Densidade.
- Velocidade.
- Resistência.
- Combinações.
- Corrupção.
- Evolução.
- Comportamento.
- Ambiente.

A identidade do jogo deve permanecer consistente em todas as expansões.

**Princípio fundamental do projeto:**

> Every character has weight. Every weight has power. Every symbol has a purpose.

**Symbolstorm — Survive the symbols. Master the weight.**
