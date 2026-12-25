// CCP SDE 20261125T110706Z dogmaAttributes and icons. Images from the EVE client resource cache.
const officialShipAttributeIcons = {
  // mass (4) · res:/ui/texture/icons/2_64_10.png
  "mass": "mass.png",
  // hp (9) · res:/ui/texture/icons/2_64_9.png
  "structure hitpoints": "structure_volume.png",
  // powerOutput (11) · res:/ui/texture/icons/2_64_7.png
  "powergrid": "powergrid.png",
  "powergrid output": "powergrid.png",
  // lowSlots (12) · res:/ui/texture/icons/8_64_9.png
  "low slots": "low_power_slots.png",
  "low power slots": "low_power_slots.png",
  // medSlots (13) · res:/ui/texture/icons/8_64_10.png
  "medium slots": "medium_power_slots.png",
  "medium power slots": "medium_power_slots.png",
  // hiSlots (14) · res:/ui/texture/icons/8_64_11.png
  "high slots": "high_power_slots.png",
  "high power slots": "high_power_slots.png",
  // maxVelocity (37) · res:/ui/texture/icons/22_32_13.png
  "maximum velocity": "maximum_velocity.png",
  // capacity (38) · res:/ui/texture/icons/3_64_13.png
  "capacity": "capacity.png",
  "cargo capacity": "capacity.png",
  // cpuOutput (48) · res:/ui/texture/icons/12_64_7.png
  "cpu": "cpu_output.png",
  "cpu output": "cpu_output.png",
  // rechargeRate (55) · res:/ui/texture/icons/22_32_16.png
  "capacitor recharge time": "recharge_time.png",
  // agility (70) · res:/ui/texture/icons/22_32_24.png
  "inertia modifier": "inertia_modifier.png",
  // maxTargetRange (76) · res:/ui/texture/icons/22_32_15.png
  "maximum target range": "targeting_range.png",
  "maximum targeting range": "targeting_range.png",
  // launcherSlotsLeft (101) · res:/ui/texture/icons/12_64_12.png
  "launcher hardpoints": "launcher_hardpoints.png",
  // turretSlotsLeft (102) · res:/ui/texture/icons/12_64_9.png
  "turret hardpoints": "turret_hardpoints.png",
  // kineticDamageResonance (109) · res:/ui/texture/icons/22_32_9.png
  "kinetic resistance": "kinetic_resistance.png",
  // thermalDamageResonance (110) · res:/ui/texture/icons/22_32_10.png
  "thermal resistance": "thermal_resistance.png",
  // explosiveDamageResonance (111) · res:/ui/texture/icons/22_32_11.png
  "explosive resistance": "explosive_resistance.png",
  // emDamageResonance (113) · res:/ui/texture/icons/22_32_12.png
  "em resistance": "em_resistance.png",
  // volume (161) · res:/ui/texture/icons/2_64_9.png
  "volume": "structure_volume.png",
  "packaged volume": "structure_volume.png",
  // chargeRate (56) and chargeGroup1–5 · res:/ui/texture/icons/22_32_21.png
  "charges per cycle": "module_charges.png",
  "used with (charge group)": "module_charges.png",
  // maxLockedTargets (192) · res:/ui/texture/icons/4_64_12.png
  "max locked targets": "maximum_locked_targets.png",
  "maximum locked targets": "maximum_locked_targets.png",
  // scanRadarStrength (208) · res:/ui/texture/icons/22_32_28.png
  "sensor: radar": "sensor_radar.png",
  // scanLadarStrength (209) · res:/ui/texture/icons/22_32_27.png
  "sensor: ladar": "sensor_ladar.png",
  // scanMagnetometricStrength (210) · res:/ui/texture/icons/22_32_26.png
  "sensor: magnetometric": "sensor_magnetometric.png",
  // scanGravimetricStrength (211) · res:/ui/texture/icons/22_32_25.png
  "sensor: gravimetric": "sensor_gravimetric.png",
  // shieldCapacity (263) · res:/ui/texture/icons/22_32_7.png
  "shield capacity": "shield_capacity.png",
  // armorHP (265) · res:/ui/texture/icons/22_32_6.png
  "armor hitpoints": "armor_hitpoints.png",
  // droneCapacity (283) · res:/ui/texture/icons/11_64_16.png
  "drones": "drone_capacity.png",
  "drone capacity": "drone_capacity.png",
  // shieldRechargeRate (479) · res:/ui/texture/icons/22_32_16.png
  "shield recharge time": "recharge_time.png",
  // capacitorCapacity (482) · res:/ui/texture/icons/1_64_5.png
  "capacitor": "capacitor_capacity.png",
  "capacitor capacity": "capacitor_capacity.png",
  // signatureRadius (552) · res:/ui/texture/icons/22_32_14.png
  "signature radius": "signature_radius.png",
  // scanResolution (564) · res:/ui/texture/icons/3_64_9.png
  "scan resolution": "scan_resolution.png",
  // upgradeCapacity (1132) · res:/ui/texture/icons/55_64_13.png
  "calibration": "calibration.png",
  // rigSlots (1137) · res:/ui/texture/icons/68_64_1.png
  "rig slots": "rig_slots.png",
  "small rig slots": "rig_slots.png",
  "medium rig slots": "rig_slots.png",
  "large rig slots": "rig_slots.png",
  "capital rig slots": "rig_slots.png",
  "x-large rig slots": "rig_slots.png",
  // droneBandwidth (1271) · res:/ui/texture/icons/56_64_5.png
  "drone bandwidth": "drone_bandwidth.png",
  // energyWarfareResistance (2045) · res:/ui/texture/icons/2_64_7.png
  "capacitor warfare resistance": "powergrid.png",
  // sensorDampenerResistance (2112) · res:/ui/texture/icons/3_64_9.png
  "sensor warfare resistance": "scan_resolution.png",
  // weaponDisruptionResistance (2113) · res:/ui/texture/icons/22_32_22.png
  "weapon disruption resistance": "weapon_disruption_resistance.png",
  // stasisWebifierResistance (2115) · res:/ui/texture/icons/22_32_13.png
  "stasis webifier resistance": "maximum_velocity.png",
  "remote electronic assistance impedance": "scan_resolution.png",
  "remote logistics impedance": "remote_logistics_impedance.png",
  "target painter resistance": "signature_radius.png",
  // maxDirectionalScanRange (5796) · res:/ui/texture/icons/22_32_15.png
  "maximum directional scan range": "targeting_range.png",
  // baseJumpBridgeCapacitorCost (6364) · res:/ui/texture/icons/2_64_7.png
  "ansiblex activation cost": "powergrid.png",
  "fleet hangar capacity": "capacity.png",
  "ship maintenance bay capacity": "capacity.png",
  "maximum jump clones": "jump_clones.png",
  "jump drive capacitor need": "jump_capacitor.png",
  "maximum jump range": "targeting_range.png",
  "jump drive fuel need": "capacity.png",
  "jump drive consumption amount": "capacity.png",
  "jump portal activation cost": "jump_capacitor.png",
  "fuel bay capacity": "capacity.png",
  // CCP uses the cargo capacity icon for specialized holds.
  "ammo hold": "capacity.png",
  "booster hold": "capacity.png",
  "cargo scan resistance": "cargo_scan_resistance.png",
  "colony resources hold": "capacity.png",
  "command center hold": "capacity.png",
  "conduit jump consumption amount": "capacity.png",
  "conduit jump passenger count": "jump_clones.png",
  "corpse hold": "capacity.png",
  "ecm resistance": "ecm_resistance.png",
  "expedition hold": "capacity.png",
  "fighter hangar capacity": "fighter_hangar.png",
  "frigate escape bay": "frigate_escape_bay.png",
  "gas hold": "capacity.png",
  "heavy fighter squadrons": "fighter_squadrons.png",
  "ice hold": "capacity.png",
  "launch tubes": "launch_tubes.png",
  "light fighter squadrons": "fighter_squadrons.png",
  "mineral hold": "capacity.png",
  "mining hold": "capacity.png",
  "mobile depot hold": "capacity.png",
  "planetary commodities hold": "capacity.png",
  "quafe hold": "capacity.png",
  "recloner consumption type": "capacity.png",
  "remote capacitor transmitter impedance": "remote_capacitor_impedance.png",
  "subsystem hold": "capacity.png",
  "support fighter squadrons": "fighter_squadrons.png",
};

const officialJumpFuelIcons = new Map([
  ['Helium Isotopes', 'helium_isotopes.png'],
  ['Hydrogen Isotopes', 'hydrogen_isotopes.png'],
  ['Oxygen Isotopes', 'oxygen_isotopes.png'],
  ['Nitrogen Isotopes', 'nitrogen_isotopes.png']
]);
