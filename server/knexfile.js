import { buildKnexConfig } from './src/config/db.js';

export default {
    get development() { return buildKnexConfig('development'); },
    get test() { return buildKnexConfig('test'); },
    get production() { return buildKnexConfig('production'); },
};