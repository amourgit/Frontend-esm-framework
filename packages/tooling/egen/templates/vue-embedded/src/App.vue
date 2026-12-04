<script setup lang="ts">
import { useEgen, useEgenLocale, useEgenNotify } from '@egen-civitas/sdk/vue';

const egen = useEgen();
const locale = useEgenLocale();
const { notify } = useEgenNotify();
</script>

<template>
  <main :lang="locale">
    <h1>__TITLE__</h1>
    <p v-if="!egen">Connexion au Shell…</p>
    <template v-else>
      <p>Mode : {{ egen.mode }}</p>
      <button @click="notify({ kind: 'success', title: 'Enregistré' })">Enregistrer</button>
    </template>
  </main>
</template>
