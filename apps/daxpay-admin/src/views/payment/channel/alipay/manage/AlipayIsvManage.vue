<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ProductBindingCheckResult } from '#/api/payment/check/product-binding-check.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductBindingCheckApi } from '#/api/payment/check/product-binding-check.api';

  defineOptions({ name: 'AlipayIsvManage' });

  /** 通道商户工作台磁贴: 通用磁贴 + 配置检查动作标识/跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 配置检查动作标识(用于反查产品绑定检查结果出角标) */
    checkAction?: string;
    /** 卡片跳转路由(不带时由 key 分支处理) */
    route?: string;
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const loading = ref(false);
  // 是否沙箱环境
  const sandbox = ref(false);
  // 绑定检查结果
  const checkResult = ref<null | ProductBindingCheckResult>(null);

  /**
   * 功能卡片配置
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.alipayManage.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'isvApp',
          title: $t('payment.channel.alipayManage.cardIsvApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.channel.alipayManage.cardIsvAppDesc'),
          // 配置检查动作标识(跳转应用管理页)
          checkAction: 'openAppManage',
          route: '/payment/config/product/app-manage',
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 根据动作标识获取卡片配置状态: true=全部已配置, false=有未配置, null=无检查项 */
  function getCardStatus(action?: string): boolean | null {
    if (!action || !checkResult.value) {
      return null;
    }
    const items = checkResult.value.items.filter((i) => i.action === action);
    if (items.length === 0) {
      return null;
    }
    return items.every((i) => i.configured);
  }

  /** 卡片配置状态(按卡片 key 索引, 供磁贴 #badge 插槽使用; 不参与检查的卡不入表) */
  const cardStatusByKey = computed<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    functionCards.value.forEach((group) => {
      group.cards.forEach((card) => {
        const status = getCardStatus(card.checkAction);
        if (status !== null) {
          map[card.key] = status;
        }
      });
    });
    return map;
  });

  /** 加载绑定检查结果 */
  async function loadCheck() {
    try {
      const res = await ProductBindingCheckApi.check('alipay_isv');
      checkResult.value = res.data;
    } catch {
      // 检查失败时不阻塞页面, 仅不展示检查状态
      checkResult.value = null;
    }
  }

  /** 初始化（由分发页调用） */
  async function init(isSandbox: boolean) {
    sandbox.value = isSandbox;
    await loadCheck();
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.route) {
      router.push({ path: card.route });
    }
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <a-spin :spinning="loading">
      <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
      <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
        <!-- 卡片配置状态徽标: 按卡片检查动作反查产品绑定检查结果(不参与检查的卡不渲染) -->
        <template #badge="{ card }">
          <a-tooltip
            v-if="cardStatusByKey[card.key] !== undefined"
            :title="
              cardStatusByKey[card.key]
                ? $t('productBindingCheck.summary.allDone')
                : $t('productBindingCheck.summary.pending')
            "
          >
            <IconifyIcon
              :icon="
                cardStatusByKey[card.key] ? 'ant-design:check-circle-filled' : 'ant-design:exclamation-circle-filled'
              "
              :class="cardStatusByKey[card.key] ? 'h-5 w-5 text-success' : 'h-5 w-5 text-warning'"
            />
          </a-tooltip>
        </template>
      </WorkbenchTileGrid>
    </a-spin>
  </div>
</template>
