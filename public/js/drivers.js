// Fictional drivers and teams. Stats on a 1–10 scale.
export const DRIVERS = [
  { id: 'nova',   name: 'Nova Reyes',     team: 'Aurora Velocity',  num: 7,  color: '#ff2e88', speed: 8, accel: 7, grip: 7 },
  { id: 'kai',    name: 'Kai Lindqvist',  team: 'Frostline Racing', num: 21, color: '#19e6ff', speed: 7, accel: 8, grip: 7 },
  { id: 'zara',   name: 'Zara Okonkwo',   team: 'Solaris GP',       num: 4,  color: '#ffd23f', speed: 9, accel: 6, grip: 6 },
  { id: 'leo',    name: 'Leo Marchetti',  team: 'Vento Rosso',      num: 16, color: '#ff4b2b', speed: 7, accel: 7, grip: 8 },
  { id: 'mika',   name: 'Mika Tanaka',    team: 'Kitsune Motors',   num: 11, color: '#b26bff', speed: 6, accel: 9, grip: 7 },
  { id: 'omar',   name: 'Omar Haddad',    team: 'Desert Falcon',    num: 33, color: '#3cff78', speed: 8, accel: 6, grip: 8 },
  { id: 'ines',   name: 'Inès Laurent',   team: 'Bleu Lumière',     num: 9,  color: '#3d7bff', speed: 6, accel: 8, grip: 9 },
  { id: 'jax',    name: 'Jax Morrow',     team: 'Ironclad Racing',  num: 55, color: '#ff9a1f', speed: 9, accel: 7, grip: 5 }
];
export const driverById = id => DRIVERS.find(d => d.id === id) || DRIVERS[0];
