import { createEgenPlugin } from '@egen-civitas/sdk/vue';
import { createApp } from 'vue';
import App from './App.vue';
import { egenOptions } from './egen';

createApp(App).use(createEgenPlugin(egenOptions)).mount('#app');
