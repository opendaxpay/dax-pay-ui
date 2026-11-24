<script lang="ts" setup>
  import type { LifecycleStep } from '../types';

  import { computed } from 'vue';

  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  defineOptions({ name: 'LifecycleSteps' });

  /**
   * 生命周期步骤条(支付/退款详情共用)
   *
   * 已发生 = 绿底白勾 + 时间; 未发生 = 灰色空心圆 + 事实说明; 失败 = 红底白叉。
   * 连接线仅在下一条节点已完成时为绿色。
   */
  const props = defineProps<{ steps: LifecycleStep[] }>();

  // 第二行只放一项: 已完成节点显示时间(缺失回落事实说明), 未完成节点显示事实说明(缺失回落时间)
  const stepTexts = computed(() =>
    props.steps.map((step) =>
      step.done ? formatDateTime(step.time) || step.idle || '' : step.idle || formatDateTime(step.time) || '',
    ),
  );

  /** 节点样式: 已完成=绿底白勾, 失败=红底白叉, 未发生=灰色空心圆 */
  function nodeClass(step: LifecycleStep): string {
    if (step.done) {
      return 'bg-green-500';
    }
    if (step.error) {
      return 'bg-red-500';
    }
    return 'border border-zinc-300 bg-white dark:border-gray-600 dark:bg-gray-700';
  }

  /** 步骤名样式: 已完成/失败用正常文字色, 未发生置灰 */
  function nameClass(step: LifecycleStep): string {
    return step.done || step.error ? 'font-medium text-foreground' : 'text-muted-foreground';
  }
</script>

<template>
  <div class="flex max-w-[1000px]">
    <div v-for="(step, index) in steps" :key="step.name" class="min-w-0 flex-1 flex-col">
      <div class="flex items-center">
        <span
          class="flex h-5 w-5 flex-none items-center justify-center rounded-full text-xs text-white"
          :class="nodeClass(step)"
        >
          <IconifyIcon v-if="step.done" icon="ant-design:check-outlined" />
          <IconifyIcon v-else-if="step.error" icon="ant-design:close-outlined" />
        </span>
        <span class="ml-2 whitespace-nowrap text-[13px]" :class="nameClass(step)">{{ step.name }}</span>
        <span
          v-if="index < steps.length - 1"
          class="mx-2 h-px min-w-4 flex-1"
          :class="steps[index + 1]?.done ? 'bg-green-400' : 'bg-gray-200 dark:bg-gray-600'"
        ></span>
      </div>
      <div
        v-if="stepTexts[index]"
        class="mt-1.5 truncate pl-7 font-mono text-xs text-muted-foreground"
        :title="stepTexts[index]"
      >
        {{ stepTexts[index] }}
      </div>
    </div>
  </div>
</template>
