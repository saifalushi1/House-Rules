import type {Engine} from '../core/engine';
import type {Rules} from '../../shared/types';
import type {World} from './base';
import {Forest} from './forest';
import {Beach} from './beach';
import {Rooftop} from './rooftop';
import {Space} from './space';
import {Dungeon} from './dungeon';
import {Speakeasy} from './speakeasy';
import {Garage} from './garage';
const worlds:Partial<Record<Rules['background'],new(e:Engine)=>World>>={forest:Forest,beach:Beach,rooftop:Rooftop,space:Space,dungeon:Dungeon,speakeasy:Speakeasy,garage:Garage};
export function makeWorld(key:Rules['background'],e:Engine):World{return new(worlds[key]??Forest)(e);}
