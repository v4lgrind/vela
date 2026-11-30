<script setup lang="ts">
import type { VariantProps } from "class-variance-authority"
import type { ToggleGroupItemProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { injectToggleGroupRootContext, ToggleGroupItem, useForwardProps } from "reka-ui"
import { computed, inject } from "vue"
import { cn } from "@/lib/utils"
import { toggleVariants } from '@/components/ui/toggle'

type ToggleGroupVariants = VariantProps<typeof toggleVariants>

const props = defineProps<ToggleGroupItemProps & {
  class?: HTMLAttributes["class"]
  variant?: ToggleGroupVariants["variant"]
  size?: ToggleGroupVariants["size"]
}>()

const context = inject<ToggleGroupVariants>("toggleGroup")

const delegatedProps = reactiveOmit(props, "class", "size", "variant")

const forwardedProps = useForwardProps(delegatedProps)

// A single-choice group is a radio group: Android TalkBack (and tests) then
// read which option is chosen, which aria-pressed alone does not convey there.
const root = injectToggleGroupRootContext()
const radio = computed(() => root.isSingle.value
  ? { role: "radio", "aria-checked": root.modelValue.value === props.value, "aria-pressed": undefined }
  : {})
</script>

<template>
  <ToggleGroupItem
    v-slot="slotProps"
    v-bind="{ ...forwardedProps, ...radio }" :class="cn(toggleVariants({
      variant: context?.variant || variant,
      size: context?.size || size,
    }), props.class)"
  >
    <slot v-bind="slotProps" />
  </ToggleGroupItem>
</template>
