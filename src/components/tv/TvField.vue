<template>
  <div data-tv-row>
    <label data-tv-field class="flex min-h-14 items-center gap-4 rounded-xl bg-surface-raised px-5">
      <span v-if="label" class="w-36 shrink-0 text-lg text-text-muted">{{ label }}</span>
      <!-- Not `v-model`: it waits for the end of a word, which the keyboard of the television only gives when it closes. -->
      <input :id="name" :value="model" :type="type" :disabled="disabled" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"
        :inputmode="inputmode" :maxlength="maxlength" :enterkeyhint="next ? 'next' : 'go'" :aria-label="label ?? ariaLabel" :placeholder="placeholder"
        class="min-w-0 flex-1 bg-transparent text-[22px] font-medium text-text-heading outline-none placeholder:text-text-muted"
        @input="model = ($event.target as HTMLInputElement).value" @keydown.enter.prevent="emit('done')" />
    </label>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  name: string;
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  type?: 'text' | 'password';
  inputmode?: 'url' | 'numeric' | 'text';
  maxlength?: number;
  /** Another field follows. */
  next?: boolean;
  disabled?: boolean;
}>(), { type: 'text' });
/** The keyboard's Enter key. */
const emit = defineEmits<{ done: [] }>();
const model = defineModel<string>({ required: true });
</script>
