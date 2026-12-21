export type VehicleType = 'car' | 'van' | 'truck';

export interface VehicleSpec {
  type: VehicleType;
  name: string;
  /** kg, the whole vehicle */
  mass: number;
  wheelbase: number;
  wheelRadius: number;
  /** height of the body's centre line above the wheel centres */
  bodyLift: number;
  /** cruising speed, m/s */
  speed: number;
  /** most acceleration or braking the tyres manage, m/s² */
  grip: number;
  color: string;
}

export const VEHICLES: Record<VehicleType, VehicleSpec> = {
  car: {
    type: 'car',
    name: 'Car',
    mass: 800,
    wheelbase: 2.2,
    wheelRadius: 0.38,
    bodyLift: 0.55,
    speed: 5,
    grip: 6,
    color: '#38bdf8',
  },
  van: {
    type: 'van',
    name: 'Van',
    mass: 1300,
    wheelbase: 2.6,
    wheelRadius: 0.42,
    bodyLift: 0.8,
    speed: 4.5,
    grip: 5,
    color: '#ffcc00',
  },
  truck: {
    type: 'truck',
    name: 'Truck',
    mass: 2600,
    wheelbase: 3.6,
    wheelRadius: 0.5,
    bodyLift: 1,
    speed: 3.5,
    grip: 4,
    color: '#fb923c',
  },
};
