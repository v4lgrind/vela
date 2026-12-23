<template>
  <Dialog v-model:open="open">
    <DialogContent :aria-describedby="undefined" class="top-[30%] w-[420px] gap-4 rounded-2xl border-border-default bg-surface p-6 shadow-none sm:rounded-2xl [&>button]:hidden">
      <DialogTitle class="text-[22px] font-semibold text-text-heading">{{ t('login.pinFor', { name }) }}</DialogTitle>
      <TvField v-model="pin" name="pin" :aria-label="t('login.pinFor', { name })" type="password" inputmode="numeric" :maxlength="4" @done="submit" />
      <p role="status" class="min-h-6 text-[17px]" :class="error ? 'text-error' : 'text-text-muted'">{{ busy ? t('login.connecting') : error }}</p>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import TvField from '@/components/tv/TvField.vue';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AuthError } from '@/domain';
import type { AuthStep } from '@/domain';
import { authMessage } from '@/utils/authMessage';

/** PIN of a Plex Home profile. Closing the dialog cancels: an answer that comes after that is ignored. */
const props = defineProps<{ name: string; check: (pin: string) => Promise<AuthStep> }>();
const emit = defineEmits<{ step: [step: AuthStep]; /** The sign-in itself is no longer valid: no PIN will do. */ expired: [] }>();
const open = defineModel<boolean>('open', { required: true });
const { t } = useI18n();

const pin = ref('');
const busy = ref(false);
const error = ref<string | null>(null);
let attempt = 0;

function reset() {
  attempt += 1;
  pin.value = '';
  busy.value = false;
  error.value = null;
}
watch(open, reset);
onBeforeUnmount(reset);

async function submit() {
  if (!open.value || busy.value || pin.value.length !== 4) return;
  busy.value = true;
  error.value = null;
  const current = attempt;
  try {
    const step = await props.check(pin.value);
    if (current === attempt) emit('step', step);
  } catch (e) {
    if (current !== attempt) return;
    if (e instanceof AuthError && e.reason === 'expired') return emit('expired');
    error.value = authMessage(t, e, { 'invalid-credentials': 'login.wrongPin', unreachable: 'login.pinUnchecked', unknown: 'login.pinUnchecked' });
    pin.value = '';
  } finally {
    if (current === attempt) busy.value = false;
  }
}
// No key to press after the last digit.
watch(pin, submit);
</script>
