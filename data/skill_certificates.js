// Shared certificate requirements confirmed to match across multiple ships.
const skillCertificates = {
  'Electronic Counter Measures': {
    'I': ['CPU Management I', 'Electronic Warfare I'],
    'II': ['Frequency Modulation I', 'CPU Management III', 'Electronic Warfare II'],
    'III': ['Frequency Modulation III', 'CPU Management IV', 'Electronic Warfare III', 'Long Distance Jamming III'],
    'IV': ['Frequency Modulation IV', 'Signal Dispersion IV', 'CPU Management V', 'Electronic Warfare IV', 'Long Distance Jamming IV'],
    'V': ['Frequency Modulation V', 'Signal Dispersion V', 'CPU Management V', 'Electronic Warfare V', 'Long Distance Jamming V']
  },
  'Capacitor Emission': {
    'I': ['Science II', 'Power Grid Management III', 'Capacitor Emission Systems I'],
    'II': ['Science II', 'Power Grid Management III', 'Capacitor Emission Systems II'],
    'III': ['Science II', 'Power Grid Management III', 'Capacitor Emission Systems III'],
    'IV': ['Science II', 'Power Grid Management III', 'Capacitor Emission Systems IV'],
    'V': ['Science II', 'Power Grid Management III', 'Capacitor Emission Systems V']
  },
  'Remote Shield Booster': {
    'I': ['Science II', 'Power Grid Management III', 'Shield Emission Systems I'],
    'II': ['Science II', 'Power Grid Management III', 'Shield Emission Systems II'],
    'III': ['Science II', 'Power Grid Management III', 'Shield Emission Systems III'],
    'IV': ['Science II', 'Power Grid Management III', 'Shield Emission Systems IV'],
    'V': ['Science II', 'Power Grid Management III', 'Shield Emission Systems V']
  },
  'Light Drones': {
    'I': ['Drones IV', 'Drone Avionics I', 'Drone Navigation I', 'Light Drone Operation I', 'Drone Durability I'],
    'II': ['CPU Management I', 'Electronic Warfare IV', 'Drones V', 'Drone Avionics III', 'Advanced Drone Avionics III', 'Drone Navigation III', 'Drone Interfacing III', 'Drone Sharpshooting III', 'Light Drone Operation III', 'Drone Durability III'],
    'III': ['CPU Management I', 'Electronic Warfare IV', 'Drones V', 'Drone Avionics IV', 'Advanced Drone Avionics IV', 'Drone Navigation IV', 'Drone Interfacing IV', 'Drone Sharpshooting IV', 'Light Drone Operation IV', 'Drone Durability IV'],
    'IV': ['CPU Management I', 'Electronic Warfare IV', 'Amarr Drone Specialization I', 'Minmatar Drone Specialization I', 'Gallente Drone Specialization I', 'Caldari Drone Specialization I', 'Drones V', 'Drone Avionics V', 'Advanced Drone Avionics IV', 'Drone Navigation IV', 'Drone Interfacing IV', 'Drone Sharpshooting IV', 'Light Drone Operation V', 'Drone Durability IV'],
    'V': ['CPU Management I', 'Electronic Warfare IV', 'Amarr Drone Specialization V', 'Minmatar Drone Specialization V', 'Gallente Drone Specialization V', 'Caldari Drone Specialization V', 'Drones V', 'Drone Avionics V', 'Advanced Drone Avionics V', 'Drone Navigation V', 'Drone Interfacing V', 'Drone Sharpshooting V', 'Light Drone Operation V', 'Drone Durability V']
  },
  'Tracking Disruption': {
    'I': ['CPU Management III', 'Electronic Warfare I', 'Weapon Disruption I'],
    'II': ['CPU Management III', 'Electronic Warfare II', 'Weapon Disruption II', 'Frequency Modulation I'],
    'III': ['CPU Management IV', 'Electronic Warfare III', 'Weapon Disruption III', 'Long Distance Jamming III', 'Frequency Modulation III'],
    'IV': ['CPU Management V', 'Electronic Warfare III', 'Weapon Disruption IV', 'Long Distance Jamming IV', 'Frequency Modulation IV', 'Weapon Destabilization IV'],
    'V': ['CPU Management V', 'Electronic Warfare III', 'Weapon Disruption V', 'Long Distance Jamming V', 'Frequency Modulation V', 'Weapon Destabilization V']
  },
  'Ladar Target Management': {
    'I': ['CPU Management I', 'Target Management I'],
    'II': ['CPU Management II', 'Long Range Targeting I', 'Target Management III', 'Signature Analysis I'],
    'III': ['Ladar Sensor Compensation III', 'CPU Management IV', 'Long Range Targeting III', 'Target Management IV', 'Signature Analysis III'],
    'IV': ['Ladar Sensor Compensation IV', 'CPU Management IV', 'Long Range Targeting IV', 'Target Management V', 'Signature Analysis IV'],
    'V': ['Ladar Sensor Compensation V', 'CPU Management IV', 'Long Range Targeting V', 'Target Management V', 'Signature Analysis V']
  },
  'Small Projectile Turret': {
    'I': ['Gunnery III', 'Small Projectile Turret I', 'Rapid Firing I', 'Sharpshooter I', 'Motion Prediction I'],
    'II': ['Gunnery IV', 'Small Projectile Turret III', 'Rapid Firing III', 'Sharpshooter III', 'Motion Prediction III', 'Surgical Strike III', 'Trajectory Analysis III'],
    'III': ['Gunnery IV', 'Small Projectile Turret IV', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Surgical Strike IV', 'Trajectory Analysis IV'],
    'IV': ['Gunnery V', 'Small Projectile Turret V', 'Small Artillery Specialization I', 'Small Autocannon Specialization I', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Surgical Strike IV', 'Trajectory Analysis IV'],
    'V': ['Gunnery V', 'Small Projectile Turret V', 'Small Artillery Specialization V', 'Small Autocannon Specialization V', 'Rapid Firing V', 'Sharpshooter V', 'Motion Prediction V', 'Surgical Strike V', 'Trajectory Analysis V']
  },
  'Target Painting': {
    'I': ['CPU Management III', 'Electronic Warfare I', 'Target Painting I'],
    'II': ['CPU Management III', 'Electronic Warfare II', 'Frequency Modulation I', 'Target Painting II'],
    'III': ['CPU Management IV', 'Electronic Warfare III', 'Long Distance Jamming III', 'Frequency Modulation III', 'Target Painting III'],
    'IV': ['CPU Management V', 'Electronic Warfare III', 'Long Distance Jamming IV', 'Frequency Modulation IV', 'Target Painting IV', 'Signature Focusing IV'],
    'V': ['CPU Management V', 'Electronic Warfare III', 'Long Distance Jamming V', 'Frequency Modulation V', 'Target Painting V', 'Signature Focusing V']
  },
  'Armor Reinforcement': {
    'I': ['Mechanics I', 'Hull Upgrades I'],
    'II': ['Mechanics II', 'Hull Upgrades II'],
    'III': ['Mechanics III', 'Hull Upgrades III'],
    'IV': ['Mechanics IV', 'Hull Upgrades IV'],
    'V': ['Mechanics V', 'Hull Upgrades V']
  },
  'Armor Tanking': {
    'I': ['Mechanics I', 'Repair Systems I', 'Hull Upgrades I'],
    'II': ['Mechanics III', 'Repair Systems II', 'Hull Upgrades III'],
    'III': ['Mechanics IV', 'Repair Systems III', 'Hull Upgrades IV', 'Armor Layering I', 'EM Armor Compensation I', 'Explosive Armor Compensation I', 'Kinetic Armor Compensation I', 'Thermal Armor Compensation I'],
    'IV': ['Mechanics V', 'Repair Systems IV', 'Hull Upgrades V', 'Armor Layering III', 'EM Armor Compensation IV', 'Explosive Armor Compensation IV', 'Kinetic Armor Compensation IV', 'Thermal Armor Compensation IV'],
    'V': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Armor Layering V', 'EM Armor Compensation V', 'Explosive Armor Compensation V', 'Kinetic Armor Compensation V', 'Thermal Armor Compensation V']
  },
  'Capital Armor Tanking': {
    'I': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Capital Repair Systems I'],
    'II': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Capital Repair Systems II', 'EM Armor Compensation I', 'Explosive Armor Compensation I', 'Kinetic Armor Compensation I', 'Thermal Armor Compensation I', 'Resistance Phasing I'],
    'III': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Capital Repair Systems III', 'EM Armor Compensation III', 'Explosive Armor Compensation III', 'Kinetic Armor Compensation III', 'Thermal Armor Compensation III', 'Resistance Phasing III'],
    'IV': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Capital Repair Systems IV', 'EM Armor Compensation IV', 'Explosive Armor Compensation IV', 'Kinetic Armor Compensation IV', 'Thermal Armor Compensation IV', 'Resistance Phasing IV'],
    'V': ['Mechanics V', 'Repair Systems V', 'Hull Upgrades V', 'Capital Repair Systems V', 'EM Armor Compensation V', 'Explosive Armor Compensation V', 'Kinetic Armor Compensation V', 'Thermal Armor Compensation V', 'Resistance Phasing V']
  },
  'Capital Remote Armor Repairer': {
    'I': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems V', 'Capital Remote Armor Repair Systems I'],
    'II': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems V', 'Capital Remote Armor Repair Systems II'],
    'III': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems V', 'Capital Remote Armor Repair Systems III'],
    'IV': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems V', 'Capital Remote Armor Repair Systems IV'],
    'V': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems V', 'Capital Remote Armor Repair Systems V']
  },
  'Cloaking': {
    'I': ['CPU Management IV', 'Cloaking I'],
    'II': ['CPU Management IV', 'Cloaking II'],
    'III': ['Mechanics III', 'CPU Management IV', 'Cloaking III'],
    'IV': ['Mechanics III', 'CPU Management IV', 'Cloaking IV'],
    'V': ['Mechanics III', 'CPU Management IV', 'Cloaking V']
  },
  'Core Spaceship Operation': {
    'I': ['CPU Management I', 'Science I', 'Power Grid Management I', 'Capacitor Systems Operation I'],
    'II': ['Energy Grid Upgrades I', 'CPU Management III', 'Electronics Upgrades I', 'Science I', 'Power Grid Management III', 'Capacitor Systems Operation III', 'Capacitor Management I'],
    'III': ['Energy Grid Upgrades III', 'CPU Management IV', 'Electronics Upgrades III', 'Science I', 'Power Grid Management IV', 'Capacitor Systems Operation IV', 'Capacitor Management III'],
    'IV': ['Energy Grid Upgrades IV', 'CPU Management V', 'Electronics Upgrades IV', 'Science I', 'Power Grid Management V', 'Capacitor Systems Operation V', 'Capacitor Management IV'],
    'V': ['Energy Grid Upgrades V', 'CPU Management V', 'Electronics Upgrades V', 'Science I', 'Power Grid Management V', 'Capacitor Systems Operation V', 'Capacitor Management V']
  },
  'Core Weapon Fitting': {
    'I': ['Gunnery II', 'Weapon Upgrades I'],
    'II': ['Gunnery II', 'Weapon Upgrades III'],
    'III': ['Gunnery II', 'Weapon Upgrades V', 'Advanced Weapon Upgrades I'],
    'IV': ['Gunnery II', 'Weapon Upgrades V', 'Advanced Weapon Upgrades IV'],
    'V': ['Gunnery II', 'Weapon Upgrades V', 'Advanced Weapon Upgrades V']
  },
  'Corporation Management': {
    'I': ['Social III', 'Corporation Management II', 'Diplomatic Relations I', 'Anchoring III'],
    'II': ['Social III', 'Corporation Management IV', 'Diplomatic Relations III', 'Anchoring IV'],
    'III': ['Social III', 'Corporation Management V', 'Diplomatic Relations IV', 'Starbase Defense Management IV', 'Megacorp Management IV', 'Anchoring V'],
    'IV': ['Social III', 'Corporation Management V', 'Diplomatic Relations IV', 'Starbase Defense Management V', 'Megacorp Management V', 'Empire Control V', 'Anchoring V', 'Sovereignty IV'],
    'V': ['Social III', 'Corporation Management V', 'Diplomatic Relations V', 'Starbase Defense Management V', 'Megacorp Management V', 'Empire Control V', 'Anchoring V', 'Sovereignty V']
  },
  'Gravimetric Target Management': {
    'I': ['CPU Management I', 'Target Management I'],
    'II': ['CPU Management II', 'Long Range Targeting I', 'Target Management III', 'Signature Analysis I'],
    'III': ['Gravimetric Sensor Compensation III', 'CPU Management IV', 'Long Range Targeting III', 'Target Management IV', 'Signature Analysis III'],
    'IV': ['Gravimetric Sensor Compensation IV', 'CPU Management IV', 'Long Range Targeting IV', 'Target Management V', 'Signature Analysis IV'],
    'V': ['Gravimetric Sensor Compensation V', 'CPU Management IV', 'Long Range Targeting V', 'Target Management V', 'Signature Analysis V']
  },
  'Magnetometric Target Management': {
    'I': ['CPU Management I', 'Target Management I'],
    'II': ['CPU Management II', 'Long Range Targeting I', 'Target Management III', 'Signature Analysis I'],
    'III': ['CPU Management IV', 'Magnetometric Sensor Compensation III', 'Long Range Targeting III', 'Target Management IV', 'Signature Analysis III'],
    'IV': ['CPU Management IV', 'Magnetometric Sensor Compensation IV', 'Long Range Targeting IV', 'Target Management V', 'Signature Analysis IV'],
    'V': ['CPU Management IV', 'Magnetometric Sensor Compensation V', 'Long Range Targeting V', 'Target Management V', 'Signature Analysis V']
  },
  'Navigation': {
    'I': ['Navigation I', 'Spaceship Command I'],
    'II': ['Warp Drive Operation I', 'Navigation III', 'Afterburner I', 'Acceleration Control I', 'Evasive Maneuvering I', 'Spaceship Command II'],
    'III': ['Warp Drive Operation III', 'Navigation IV', 'Afterburner III', 'Fuel Conservation I', 'Acceleration Control III', 'Evasive Maneuvering III', 'Spaceship Command III'],
    'IV': ['Warp Drive Operation IV', 'Navigation V', 'Afterburner IV', 'Fuel Conservation III', 'Acceleration Control IV', 'Evasive Maneuvering IV', 'High Speed Maneuvering III', 'Spaceship Command IV'],
    'V': ['Warp Drive Operation V', 'Navigation V', 'Afterburner V', 'Fuel Conservation V', 'Acceleration Control V', 'Evasive Maneuvering V', 'High Speed Maneuvering V', 'Spaceship Command V']
  },
  'Radar Target Management': {
    'I': ['CPU Management I', 'Target Management I'],
    'II': ['CPU Management II', 'Long Range Targeting I', 'Target Management III', 'Signature Analysis I'],
    'III': ['Radar Sensor Compensation III', 'CPU Management IV', 'Long Range Targeting III', 'Target Management IV', 'Signature Analysis III'],
    'IV': ['Radar Sensor Compensation IV', 'CPU Management IV', 'Long Range Targeting IV', 'Target Management V', 'Signature Analysis IV'],
    'V': ['Radar Sensor Compensation V', 'CPU Management IV', 'Long Range Targeting V', 'Target Management V', 'Signature Analysis V']
  },
  'Remote Armor Repairer': {
    'I': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems I'],
    'II': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems II'],
    'III': ['Mechanics III', 'Repair Systems II', 'Remote Armor Repair Systems III'],
    'IV': ['Mechanics IV', 'Repair Systems II', 'Remote Armor Repair Systems IV'],
    'V': ['Mechanics V', 'Repair Systems II', 'Remote Armor Repair Systems V']
  },
  'Data and Relic Analyzers': {
    'I': ['CPU Management II', 'Electronics Upgrades III', 'Science III', 'Power Grid Management II', 'Hacking I', 'Archaeology I', 'Survey I'],
    'II': ['CPU Management II', 'Electronics Upgrades III', 'Science III', 'Power Grid Management II', 'Hacking II', 'Archaeology II', 'Survey II'],
    'III': ['CPU Management II', 'Electronics Upgrades III', 'Science III', 'Power Grid Management II', 'Hacking III', 'Archaeology III', 'Survey III'],
    'IV': ['CPU Management II', 'Electronics Upgrades III', 'Science III', 'Power Grid Management II', 'Hacking IV', 'Archaeology IV', 'Survey III'],
    'V': ['CPU Management II', 'Electronics Upgrades III', 'Science III', 'Power Grid Management II', 'Hacking V', 'Archaeology V', 'Survey III']
  },
  'Scanning': {
    'I': ['CPU Management I', 'Science III', 'Astrometric Rangefinding I', 'Astrometrics I', 'Survey I'],
    'II': ['CPU Management I', 'Science III', 'Astrometric Rangefinding II', 'Astrometrics II', 'Survey II'],
    'III': ['CPU Management I', 'Science III', 'Astrometric Rangefinding III', 'Astrometric Acquisition III', 'Astrometrics III', 'Survey III'],
    'IV': ['CPU Management I', 'Science III', 'Astrometric Rangefinding IV', 'Astrometric Pinpointing IV', 'Astrometric Acquisition IV', 'Astrometrics IV', 'Survey IV'],
    'V': ['CPU Management I', 'Science III', 'Astrometric Rangefinding V', 'Astrometric Pinpointing V', 'Astrometric Acquisition V', 'Astrometrics V', 'Survey V']
  },
  'Salvaging': {
    'V': ['Mechanics III', 'CPU Management I', 'Salvaging V', 'Survey III']
  },
  'Sensor Dampening': {
    'I': ['CPU Management III', 'Electronic Warfare I', 'Sensor Linking I'],
    'II': ['CPU Management III', 'Electronic Warfare II', 'Sensor Linking II', 'Frequency Modulation I'],
    'III': ['CPU Management IV', 'Electronic Warfare III', 'Sensor Linking III', 'Long Distance Jamming III', 'Frequency Modulation III'],
    'IV': ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking IV', 'Long Distance Jamming IV', 'Frequency Modulation IV', 'Signal Suppression IV'],
    'V': ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking V', 'Long Distance Jamming V', 'Frequency Modulation V', 'Signal Suppression V']
  },
  'Shield Reinforcement': {
    'I': ['Power Grid Management I', 'Shield Operation I'],
    'II': ['Power Grid Management II', 'Shield Operation II'],
    'III': ['Power Grid Management III', 'Shield Operation III', 'Shield Management III'],
    'IV': ['Power Grid Management III', 'Shield Operation IV', 'Shield Management IV'],
    'V': ['Shield Operation V', 'Shield Management V', 'Power Grid Management III']
  },
  'Navigation Support': {
    'I': ['Spaceship Command I', 'Navigation I'],
    'II': ['Spaceship Command II', 'Navigation III', 'Evasive Maneuvering I', 'Warp Drive Operation I'],
    'III': ['Spaceship Command III', 'Navigation IV', 'Evasive Maneuvering III', 'Warp Drive Operation III'],
    'IV': ['Spaceship Command IV', 'Navigation V', 'Evasive Maneuvering IV', 'Warp Drive Operation IV'],
    'V': ['Spaceship Command V', 'Navigation V', 'Evasive Maneuvering V', 'Warp Drive Operation V']
  },
  'Shield Tanking': {
    'I': ['Science I', 'Power Grid Management I', 'Shield Operation I'],
    'II': ['Energy Grid Upgrades I', 'Shield Upgrades I', 'Shield Compensation I', 'Science I', 'Power Grid Management III', 'Shield Operation III', 'Shield Management I', 'Tactical Shield Manipulation I'],
    'III': ['Energy Grid Upgrades III', 'Shield Upgrades III', 'Shield Compensation III', 'Science I', 'Kinetic Shield Compensation I', 'EM Shield Compensation I', 'Thermal Shield Compensation I', 'Explosive Shield Compensation I', 'Power Grid Management III', 'Shield Operation IV', 'Shield Management III', 'Tactical Shield Manipulation III'],
    'IV': ['Energy Grid Upgrades IV', 'Shield Upgrades IV', 'Shield Compensation IV', 'Science I', 'Kinetic Shield Compensation IV', 'EM Shield Compensation IV', 'Thermal Shield Compensation IV', 'Explosive Shield Compensation IV', 'Power Grid Management III', 'Shield Operation V', 'Shield Management V', 'Tactical Shield Manipulation IV'],
    'V': ['Energy Grid Upgrades V', 'Shield Upgrades V', 'Shield Compensation V', 'Science I', 'Kinetic Shield Compensation V', 'EM Shield Compensation V', 'Thermal Shield Compensation V', 'Explosive Shield Compensation V', 'Power Grid Management III', 'Shield Operation V', 'Shield Management V', 'Tactical Shield Manipulation IV']
  },
  'Small Energy Turret': {
    'I': ['Gunnery III', 'Small Energy Turret I', 'Rapid Firing I', 'Sharpshooter I', 'Motion Prediction I', 'Controlled Bursts I'],
    'II': ['Gunnery IV', 'Small Energy Turret III', 'Rapid Firing III', 'Sharpshooter III', 'Motion Prediction III', 'Surgical Strike III', 'Controlled Bursts III', 'Trajectory Analysis III'],
    'III': ['Gunnery IV', 'Small Energy Turret IV', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Surgical Strike IV', 'Controlled Bursts IV', 'Trajectory Analysis IV'],
    'IV': ['Gunnery V', 'Small Energy Turret V', 'Small Beam Laser Specialization I', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Surgical Strike IV', 'Controlled Bursts IV', 'Trajectory Analysis IV', 'Small Pulse Laser Specialization I'],
    'V': ['Gunnery V', 'Small Energy Turret V', 'Small Beam Laser Specialization V', 'Rapid Firing V', 'Sharpshooter V', 'Motion Prediction V', 'Surgical Strike V', 'Controlled Bursts V', 'Trajectory Analysis V', 'Small Pulse Laser Specialization V']
  },
  'Small Hybrid Turret': {
    'I': ['Gunnery III', 'Small Hybrid Turret I', 'Rapid Firing I', 'Sharpshooter I', 'Motion Prediction I', 'Controlled Bursts I'],
    'II': ['Gunnery IV', 'Small Hybrid Turret III', 'Rapid Firing III', 'Sharpshooter III', 'Motion Prediction III', 'Surgical Strike III', 'Controlled Bursts III', 'Trajectory Analysis III'],
    'III': ['Gunnery IV', 'Small Hybrid Turret IV', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Surgical Strike IV', 'Controlled Bursts IV', 'Trajectory Analysis IV'],
    'IV': ['Gunnery V', 'Small Hybrid Turret V', 'Small Railgun Specialization I', 'Rapid Firing IV', 'Sharpshooter IV', 'Motion Prediction IV', 'Small Blaster Specialization I', 'Surgical Strike IV', 'Controlled Bursts IV', 'Trajectory Analysis IV'],
    'V': ['Gunnery V', 'Small Hybrid Turret V', 'Small Railgun Specialization V', 'Rapid Firing V', 'Sharpshooter V', 'Motion Prediction V', 'Small Blaster Specialization V', 'Surgical Strike V', 'Controlled Bursts V', 'Trajectory Analysis V']
  },
  'Small Missiles': {
    'I': ['Missile Launcher Operation III', 'Rapid Launch I', 'Missile Bombardment I', 'Rockets I', 'Light Missiles I', 'Missile Projection I', 'Target Navigation Prediction I'],
    'II': ['Missile Launcher Operation IV', 'Rapid Launch III', 'Missile Bombardment III', 'Rockets III', 'Light Missiles III', 'Missile Projection III', 'Warhead Upgrades III', 'Target Navigation Prediction III'],
    'III': ['Missile Launcher Operation V', 'Rapid Launch IV', 'Guided Missile Precision IV', 'Missile Bombardment IV', 'Rockets IV', 'Light Missiles IV', 'Missile Projection IV', 'Warhead Upgrades IV', 'Target Navigation Prediction IV'],
    'IV': ['Missile Launcher Operation V', 'Rapid Launch IV', 'Guided Missile Precision IV', 'Rocket Specialization I', 'Light Missile Specialization I', 'Missile Bombardment IV', 'Rockets V', 'Light Missiles V', 'Missile Projection IV', 'Warhead Upgrades IV', 'Target Navigation Prediction IV'],
    'V': ['Missile Launcher Operation V', 'Rapid Launch V', 'Guided Missile Precision V', 'Rocket Specialization V', 'Light Missile Specialization V', 'Missile Bombardment V', 'Rockets V', 'Light Missiles V', 'Missile Projection V', 'Warhead Upgrades V', 'Target Navigation Prediction V']
  },
  'Stealth Bomber Missiles': {
    'I': ['Bomb Deployment I', 'Missile Launcher Operation III', 'Target Navigation Prediction I', 'Rapid Launch I', 'Light Missiles III', 'Missile Bombardment IV', 'Missile Projection I', 'Heavy Missiles III', 'Torpedoes I'],
    'II': ['Bomb Deployment III', 'Missile Launcher Operation IV', 'Target Navigation Prediction III', 'Rapid Launch III', 'Light Missiles III', 'Missile Bombardment IV', 'Missile Projection III', 'Warhead Upgrades III', 'Heavy Missiles III', 'Torpedoes III'],
    'III': ['Bomb Deployment IV', 'Missile Launcher Operation V', 'Target Navigation Prediction IV', 'Rapid Launch IV', 'Light Missiles III', 'Guided Missile Precision IV', 'Missile Bombardment IV', 'Missile Projection IV', 'Warhead Upgrades IV', 'Heavy Missiles III', 'Torpedoes IV'],
    'IV': ['Bomb Deployment V', 'Missile Launcher Operation V', 'Target Navigation Prediction IV', 'Rapid Launch IV', 'Torpedo Specialization I', 'Light Missiles III', 'Guided Missile Precision IV', 'Missile Bombardment IV', 'Missile Projection IV', 'Warhead Upgrades IV', 'Heavy Missiles III', 'Torpedoes V'],
    'V': ['Bomb Deployment V', 'Missile Launcher Operation V', 'Target Navigation Prediction V', 'Rapid Launch V', 'Torpedo Specialization V', 'Light Missiles III', 'Guided Missile Precision V', 'Missile Bombardment V', 'Missile Projection V', 'Warhead Upgrades V', 'Heavy Missiles III', 'Torpedoes V']
  },
  'Tackling': {
    'I': ['Navigation II', 'CPU Management III', 'Propulsion Jamming I'],
    'II': ['Navigation II', 'CPU Management III', 'Propulsion Jamming II'],
    'III': ['Navigation II', 'CPU Management III', 'Propulsion Jamming III'],
    'IV': ['Navigation II', 'CPU Management III', 'Propulsion Jamming IV'],
    'V': ['Navigation II', 'CPU Management III', 'Propulsion Jamming V']
  }
};

function masteryCertificate(name, tier) {
  const skills = skillCertificates[name]?.[tier];
  if (!skills) throw new Error('Unknown skill certificate: ' + name + ' ' + tier);
  return { name, skills: [...skills] };
}

const skillCertificateDetails = {
  'Remote Shield Booster': {
    description: 'This certificate represents a level of competence in remote shield support. The holder has learned that assistance rendered to other vessels involved in combat may make the vessel providing assistance a legal target. This is a good skillset for any kind of dedicated Support Frigate, Cruiser or Logistics vessel.'
  },
  'Corporation Management': {
    description: 'This certificate represents a level of competence in corporation holding. It is a good skill set for a CEO to increase the maximum number of corporation members and races.',
    prerequisites: {
      'Diplomatic Relations': ['Corporation Management II', 'Social III'],
      'Starbase Defense Management': ['Anchoring IV'],
      'Megacorp Management': ['Corporation Management V'],
      'Empire Control': ['Megacorp Management V'],
      'Sovereignty': ['Empire Control V']
    }
  },
  'Remote Armor Repairer': {
    description: "This certificate represents a level of competence in remote armor support. The holder has learned that assistance rendered to other vessels involved in combat may make the vessel providing assistance a legal target. This is a good skillset for any kind of dedicated Support Frigate, Cruiser or Logistics vessel.",
    prerequisites: {
      'Repair Systems': ['Mechanics I'],
      'Remote Armor Repair Systems': ['Mechanics III', 'Repair Systems II']
    }
  },
  'Capital Remote Armor Repairer': {
    description: "This certificate represents a level of competence in remote capital armor support. The holder has learned that assistance rendered to other vessels involved in combat may make the vessel providing assistance a legal target. This is a good skillset for Amarr, Gallente, Minmatar Carriers and Supercarriers.",
    prerequisites: {
      'Repair Systems': ['Mechanics I'],
      'Remote Armor Repair Systems': ['Mechanics III', 'Repair Systems II'],
      'Capital Remote Armor Repair Systems': ['Remote Armor Repair Systems V']
    }
  },
  'Capital Armor Tanking': {
    description: "This certificate represents a level of competence in capital armor-based defense. The holder has learned that it's generally wise to concentrate on one particular area of defense, such as armor or shields, on a given ship. This is a good skillset for capsuleers specializing in Amarr or Gallente capital ships.",
    prerequisites: {
      'Repair Systems': ['Mechanics I'],
      'Hull Upgrades': ['Mechanics I'],
      'Capital Repair Systems': ['Mechanics V', 'Hull Upgrades V', 'Repair Systems V'],
      'EM Armor Compensation': ['Hull Upgrades IV'],
      'Explosive Armor Compensation': ['Hull Upgrades IV'],
      'Kinetic Armor Compensation': ['Hull Upgrades IV'],
      'Thermal Armor Compensation': ['Hull Upgrades IV'],
      'Resistance Phasing': ['Hull Upgrades IV']
    }
  },
  'Armor Tanking': {
    description: "This certificate represents a level of competence in active and passive armor-based defense. The holder has learned that it's generally wise to concentrate on one particular area of defense, such as armor or shields, on a given ship. This is a good skillset for capsuleers specializing in Amarr or Gallente vessels or any kind of ship boasting plenty of low slots to spare.",
    skillOrder: ['Mechanics', 'Repair Systems', 'Hull Upgrades', 'EM Armor Compensation', 'Explosive Armor Compensation', 'Kinetic Armor Compensation', 'Thermal Armor Compensation', 'Armor Layering'],
    prerequisites: {
      'Repair Systems': ['Mechanics I'],
      'Hull Upgrades': ['Mechanics I'],
      'EM Armor Compensation': ['Hull Upgrades IV'],
      'Explosive Armor Compensation': ['Hull Upgrades IV'],
      'Kinetic Armor Compensation': ['Hull Upgrades IV'],
      'Thermal Armor Compensation': ['Hull Upgrades IV'],
      'Armor Layering': ['Mechanics III']
    }
  },
  'Armor Reinforcement': {
    description: 'This certificate represents a level of competence in passive armor buffers. It is mainly used to maximize Effective Hitpoints (EHP) on highly competitive ship fittings. This is a good skillset for capsuleers looking to get the most armor buffer possible on their vessel.',
    prerequisites: { 'Hull Upgrades': ['Mechanics I'] }
  },
  'Capacitor Emission': {
    description: 'This certificate represents a level of competence in remote capacitor support. This is a good skillset for any kind of dedicated Support Frigate, Cruiser or Logistics vessel.'
  },
  'Cloaking': {
    description: 'This certificate represents a level of competence in the operation of cloaking devices. The holder has learned that cloaks cannot be activated within 2000m of most objects and spatial phenomena. This is a good skillset for capsuleers specializing in Exploration or Disruption vessels.'
  },
  'Core Spaceship Operation': {
    description: 'This certificate represents a level of competence in ship CPU, power grid and capacitor usage. This is a critical skillset for any capsuleer wishing to increase their tactical options in combat.'
  },
  'Core Weapon Fitting': {
    description: 'This certificate represents a level of competence in weapons CPU and power grid usage. This is a critical skillset for any capsuleer wishing to increase their tactical options in combat.'
  },
  'Data and Relic Analyzers': {
    description: 'This certificate represents a level of competence in the operation of analyzer modules, like Data and Relic Analyzers. The holder has learned that those modules are used in various sites related to exploration. This is a good skillset for capsuleers specializing in Exploration vessels as a whole.'
  },
  'Electronic Counter Measures': {
    description: 'This certificate represents a level of competence in the operation of Electronic Counter Measures (ECM) modules. The holder has learned ECM is a chance-based tool that, when successful, prevents the target from holding target locks. This is a good skillset for capsuleers specializing in small, medium or large Caldari Disruption vessels based on Frigate, Cruiser and Battleship hulls.'
  },
  'Gravimetric Target Management': {
    description: 'This certificate represents a level of competence with Gravimetric targeting systems. It certifies that the holder has some skill in target acquisition and management and can make use of a range of targeting-related modules. This is a critical skillset for any capsuleer facing combat.'
  },
  'Ladar Target Management': {
    description: 'This certificate represents a level of competence with Ladar targeting systems. It certifies that the holder has some skill in target acquisition and management and can make use of a range of targeting-related modules. This is a critical skillset for any capsuleer facing combat.'
  },
  'Light Drones': {
    description: 'This certificate represents level of competence in the control of light combat drones. The holder has learned that drones may be targeted and destroyed in combat. This is a good skillset for any combat-oriented capsuleer as many ships from all factions augment their capabilities through the use of drones.'
  },
  'Magnetometric Target Management': {
    description: 'This certificate represents a level of competence with Magnetometric targeting systems. It certifies that the holder has some skill in target acquisition and management and can make use of a range of targeting-related modules. This is a critical skillset for any capsuleer facing combat.'
  },
  'Navigation': {
    description: 'This certificate represents a level of competence with ship propulsion and speed enhancing modules like Afterburners and Microwarpdrives. The holder has learned that those modules consume a fair amount of capacitor while active. This is a critical skillset for any kind of operation in hazardous space.'
  },
  'Radar Target Management': {
    description: 'This certificate represents a level of competence with Radar targeting systems. It certifies that the holder has some skill in target acquisition and management and can make use of a range of targeting-related modules. This is a critical skillset for any capsuleer facing combat.'
  },
  'Salvaging': {
    description: 'This certificate represents a level of competence in the operation of salvaging modules. The holder has learned that salvager modules allow the extraction of components from ship wrecks. This is a good skillset for capsuleers specializing in ORE haulers or industrial ships.'
  },
  'Scanning': {
    description: 'This certificate represents a level of competence in scanning. The holder has learned that scan probes are a specialized tool that may be used to find hidden content or to track down capsuleers inside a solar system. This is a good skillset for capsuleers specializing in Exploration vessels as a whole.'
  },
  'Sensor Dampening': {
    description: "This certificate represents a level of competence in the operation of Remote Sensor Dampener (RSD) modules. The holder has learned that RSDs reduce the target's locking speed and locking range, making it difficult for them to acquire a target lock. This is a good skillset for capsuleers specializing in small or medium Gallente Disruption vessels based on Frigate and Cruiser hulls."
  },
  'Shield Reinforcement': {
    description: 'This certificate represents a level of competence in passive shield buffers. It is mainly used to maximize Effective Hitpoints (EHP) on highly competitive ship fittings. This is a good skillset for capsuleers looking to get the most shield buffer possible on their vessel.'
  },
  'Shield Tanking': {
    description: "This certificate represents a level of competence in active and passive shield-based defense. The holder has learned that it's generally wise to concentrate on one particular area of defense, such as armor or shields, on a given ship. This is a good skillset for capsuleers specializing in Caldari, Minmatar vessels or any kind of ship boasting plenty of med slots to spare."
  },
  'Small Energy Turret': {
    description: 'This certificate represents a level of competence in handling small energy turrets. The holder has learned that pulse lasers are short range weapons, beam lasers are long range, and both use crystal ammunition which can be swapped with no reload time. This is a good skillset for capsuleers specializing in small Amarr vessels based on Frigate and Destroyer hulls.'
  },
  'Small Hybrid Turret': {
    description: 'This certificate represents a level of competence in handling small hybrid turrets. The holder has learned that blasters are extremely close range weapons, while railguns are their counterpart at very long range, and that both use hybrid charges as ammunition. This is a good skillset for capsuleers specializing in small Caldari or Gallente vessels based on Frigate and Destroyer hulls.'
  },
  'Small Missiles': {
    description: 'This certificate represents a level of competence in operating small missile launchers. The holder has learned rocket and light missile launchers are short range weapons with a delayed time to impact. This is a good skillset for capsuleers specializing in small Caldari or Minmatar vessels based on Frigate and Destroyer hulls.'
  },
  'Small Projectile Turret': {
    description: 'This certificate represents a level of competence in handling small projectile turrets. The holder has learned that autocannons are close range weapons, while artillery cannons are medium to long range turrets with good alpha damage. This is a good skillset for capsuleers specializing in small Minmatar vessels based on Frigate and Destroyer hulls.'
  },
  'Stealth Bomber Missiles': {
    description: 'This certificate represents a level of competence in the deployment of timed munitions. The holder has learned that bombs are launched straight ahead and travel for a period of time before detonating. This is a good skillset for capsuleers specializing in Stealth Bombers Tech II Covert Ops Frigates.'
  },
  'Tackling': {
    description: "This certificate represents a level of competence in the operation of propulsion jamming modules, Stasis Webifiers, Warp Scramblers and Warp Disruptors. The holder has learned that webbers decrease the target's speed, while scramblers and disruptors prevent them from warping. This is a critical skillset for any capsuleer wishing to dictate the terms of a fight."
  },
  'Target Painting': {
    description: "This certificate represents a level of competence in the operation of Target Painter modules. The holder has learned that Target Painters increase the target's signature radius, allowing it to be locked onto faster and causing most weapons systems to inflict additional damage on it. This is a good skillset for capsuleers specializing in small or medium Minmatar Disruption vessels based on the Frigate and Cruiser hulls."
  },
  'Tracking Disruption': {
    description: "This certificate represents a level of competence in the operation of Tracking Disruptor (TD) modules. The holder has learned that TDs decrease the Optimal Range, Falloff and Tracking on the target's turrets, making it harder for their turret weapons to hit. This is a good skillset for capsuleers specializing in small or medium Amarr Disruption vessels based on Frigate and Cruiser hulls."
  }
};

const certificateGroups = {
  'Armor': [
    'Armor Reinforcement',
    'Armor Tanking',
    'Capital Armor Tanking',
    'Capital Remote Armor Repairer',
    'Remote Armor Repairer'
  ],
  'Corporation Management': [
    'Corporation Management'
  ],
  'Drones': [
    'All Combat Drones',
    'Fighters',
    'Heavy Fighters',
    'Industrial Drones',
    'Light Drones',
    'Medium Drones',
    'Support Drones'
  ],
  'Electronic Systems': [
    'Cloaking',
    'Electronic Counter Measures',
    'Sensor Dampening',
    'Sensor Linking',
    'Tackling',
    'Tactical Logistics Reconfiguration',
    'Target Painting',
    'Tracking Disruption'
  ],
  'Engineering': [
    'Capacitor Emission',
    'Capital Capacitor Emission',
    'Core Spaceship Operation',
    'Core Weapon Fitting'
  ],
  'Fleet Support': [
    'Armored Warfare Links',
    'Foreman Links',
    'Information Warfare Links',
    'Siege Warfare Links',
    'Skirmish Warfare Links'
  ],
  'Gunnery': [
    'Capital Energy Turret',
    'Capital Hybrid Turret',
    'Capital Projectile Turret',
    'Large Energy Turret',
    'Large Hybrid Turret',
    'Large Projectile Turret',
    'Medium Energy Turret',
    'Medium Hybrid Turret',
    'Medium Projectile Turret',
    'Small Energy Turret',
    'Small Hybrid Turret',
    'Small Projectile Turret',
    'Tactical Weapon Reconfiguration'
  ],
  'Missiles': [
    'Advanced Launcher Technology',
    'Capital Missiles',
    'Large Missiles',
    'Medium Missiles',
    'Small Missiles',
    'Stealth Bomber Missiles'
  ],
  'Navigation': [
    'Battleship Navigation',
    'Capital Navigation',
    'Freighter Navigation',
    'Jump Drive',
    'Navigation',
    'Navigation Support'
  ],
  'Planet Management': [
    'Planetary Interaction'
  ],
  'Production': [
    'Advanced Amarr Spaceship Technology',
    'Advanced Caldari Spaceship Technology',
    'Advanced Gallente Spaceship Technology',
    'Advanced Industrial Spaceship Manufacturing',
    'Advanced Large Spaceship Manufacturing',
    'Advanced Medium Spaceship Manufacturing',
    'Advanced Minmatar Spaceship Technology',
    'Advanced Small Spaceship Manufacturing',
    'Manufacturing Operations',
    'Tech I Capital Manufacturing',
    'Tech I Manufacturing'
  ],
  'Resource Processing': [
    'Industrial Reconfiguration',
    'Reprocessing',
    'Resource Harvesting',
    'Salvaging'
  ],
  'Scanning': [
    'Data and Relic Analyzers',
    'Scanning'
  ],
  'Science': [
    'Advanced Amarr Technology',
    'Advanced Armor Technology',
    'Advanced Attack Spaceship Technology',
    'Advanced Caldari Technology',
    'Advanced Capacitor Technology',
    'Advanced Combat Spaceship Technology',
    'Advanced Disruption Spaceship Technology',
    'Advanced Drone Technology',
    'Advanced Electronic Technology',
    'Advanced Exploration Spaceship Technology',
    'Advanced Field Effect Technology',
    'Advanced Gallente Technology',
    'Advanced Harvesting Technology',
    'Advanced Hauling Spaceship Technology',
    'Advanced Hull Technology',
    'Advanced Hybrid Technology',
    'Advanced Laser Technology',
    'Advanced Minmatar Technology',
    'Advanced Missile Technology',
    'Advanced Operations Technology',
    'Advanced Projectile Technology',
    'Advanced Propulsion Technology',
    'Advanced Resource Harvesting Spaceship Technology',
    'Advanced Shield Technology',
    'Advanced Support Spaceship Technology',
    'Advanced Tackling Spaceship Technology',
    'Advanced Warp Inhibition Technology',
    'Advanced Weapon Upgrades Technology',
    'Copying',
    'Defensive Subsystem Technology',
    'Electronic Subsystem Technology',
    'Engineering Subsystem Technology',
    'Material Efficiency Research',
    'Propulsion Subsystem Technology',
    'Research Operations',
    'Spaceship Hull Subsystem Technology',
    'Time Efficiency Research',
    'Weapon Subsystem Technology'
  ],
  'Shields': [
    'Capital Remote Shield Booster',
    'Capital Shield Tanking',
    'Remote Shield Booster',
    'Shield Reinforcement',
    'Shield Tanking'
  ],
  'Social': [
    'Social'
  ],
  'Targeting': [
    'Advanced Target Management',
    'Amarr Target Management',
    'Caldari Target Management',
    'Gallente Target Management',
    'Minmatar Target Management',
    'Supercapital Target Management',
    'Gravimetric Target Management',
    'Magnetometric Target Management',
    'Radar Target Management'
  ],
  'Trade': [
    'Trade'
  ]
};
