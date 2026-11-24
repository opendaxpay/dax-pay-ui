<script lang="ts" setup>
  import type { DetailStep } from '../types';

  import { IconifyIcon } from '@vben-core/icons';

  import { formatTime } from '../constants';

  defineOptions({ name: 'DetailSteps' });

  /**
   * 生命周期步骤条(订单/交易/回调/通知/退款多源聚合)
   *
   * 节点可点击(带 tab 或 refundId 时), 点击后由父页切 Tab 或跳退款详情;
   * 已发生节点为绿底对勾 + 时间, 未发生节点为灰色空心圆 + 事实说明(pendingText, 如「未配置」「未退款」),
   * 失败节点为红底叉号, 一眼能看出「到哪一步了」。
   */
  defineProps<{
    /** 步骤列表 */
    steps: DetailStep[];
  }>();

  const emit = defineEmits<{
    /** 点击可跳转节点 */
    select: [step: DetailStep];
  }>();

  /**
   * 节点是否可点击
   */
  function isClickable(step: DetailStep): boolean {
    return !!step.tab || !!step.refundId;
  }

  /**
   * 节点是否未发生(既未完成也非失败)
   */
  function isIdle(step: DetailStep): boolean {
    return !step.done && !step.error;
  }

  /**
   * 节点圆点样式(静态字面量, 保证 Tailwind 可扫描生成)
   */
  function nodeClass(step: DetailStep): string {
    if (step.error) {
      return 'bg-red-500 text-white';
    }
    if (step.done) {
      return 'bg-green-500 text-white';
    }
    return 'border border-gray-300 bg-white dark:border-gray-600 dark:bg-transparent';
  }

  /**
   * 节点名称样式(未发生节点弱化; 静态字面量, 保证 Tailwind 可扫描生成)
   */
  function nameClass(step: DetailStep): string {
    return isIdle(step) ? 'font-normal text-muted-foreground' : 'font-medium text-foreground';
  }

  /**
   * 第二行文案(已发生/失败显示时间, 未发生显示事实说明; 都没有则不渲染第二行)
   */
  function captionText(step: DetailStep): string {
    if (step.time) {
      return formatTime(step.time);
    }
    return step.pendingText ?? '';
  }

  /**
   * 点击节点(仅可跳转节点响应)
   */
  function handleSelect(step: DetailStep) {
    if (!isClickable(step)) {
      return;
    }
    emit('select', step);
  }
</script>

<template>
  <div class="flex w-full max-w-[1000px] items-start overflow-x-auto">
    <div
      v-for="(step, index) in steps"
      :key="step.key"
      class="flex min-w-0 flex-1 flex-col"
      :class="isClickable(step) ? 'cursor-pointer' : ''"
      @click="handleSelect(step)"
    >
      <div class="flex items-center">
        <span
          class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]"
          :class="nodeClass(step)"
        >
          <IconifyIcon v-if="step.error" icon="ant-design:close-outlined" />
          <IconifyIcon v-else-if="step.done" icon="ant-design:check-outlined" />
        </span>
        <span class="ml-2 truncate text-xs" :class="nameClass(step)">
          {{ step.name }}
        </span>
        <!-- 连接线: 下一个节点已完成才是绿色, 否则不暗示流程已走到 -->
        <span
          v-if="index < steps.length - 1"
          class="mx-2 h-px min-w-4 flex-1"
          :class="steps[index + 1]?.done ? 'bg-green-400' : 'bg-gray-200 dark:bg-gray-600'"
        ></span>
      </div>
      <div v-if="captionText(step)" class="mt-1.5 pl-7 font-mono text-xs text-muted-foreground">
        {{ captionText(step) }}
      </div>
    </div>
  </div>
</template>
