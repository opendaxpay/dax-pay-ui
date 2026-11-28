<script setup lang="ts">
  import type { ConfigSubForm } from '../config-sub-form';

  import type { ConfigCheckItem } from '#/api/payment/check/config-check.api';

  import { computed, onMounted, ref } from 'vue';

  import { PageShell } from '@daxpay/ui-biz/components/page-shell';

  import { ConfigCheckApi } from '#/api/payment/check/config-check.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useEditingGuard } from '#/hooks/useEditingGuard';
  import { usePermission } from '#/hooks/usePermission';
  import { useQueryTab } from '#/hooks/useQueryTab';
  import { $t } from '#/locales';

  import AiConfigForm from './ai/AiConfigForm.vue';
  import DevDebugConfigForm from './dev-debug/DevDebugConfigForm.vue';
  import MailConfigForm from './mail/MailConfigForm.vue';
  import MqttConfigForm from './mqtt/MqttConfigForm.vue';
  import OssConfigForm from './oss/OssConfigForm.vue';
  import SensitiveWordConfigForm from './sensitive-word/SensitiveWordConfigForm.vue';
  import UrlConfigForm from './url/UrlConfigForm.vue';
  import WebsiteConfigForm from './website/WebsiteConfigForm.vue';

  defineOptions({ name: 'PlatformConfig' });

  // 当前激活子表单实例(供常驻 header 渲染操作按钮与状态标签)
  const subForm = ref<ConfigSubForm | null>(null);

  const { hasPermission } = usePermission();

  // 平台配置侧栏页签
  interface PlatformTab {
    key: string;
    // 页签标题(同右栏头部标题)
    label: string;
    // 页签侧栏短描述
    description: string;
    // 右栏头部长描述(可选, 未配置时回退 description)
    headerDescription?: string;
    // 页签可见所需权限码(缺省=所有人可见)
    perm?: string;
  }

  const tabs: PlatformTab[] = [
    {
      key: 'url',
      // 端点配置标题
      label: $t('system.platform.url.title'),
      // 端点配置描述
      description: $t('system.platform.url.description'),
      // 端点配置头部长描述(链接拼装口径)
      headerDescription: $t('system.platform.url.headerDescription'),
    },
    {
      key: 'website',
      // 站点配置标题
      label: $t('system.platform.website.title'),
      // 站点配置描述
      description: $t('system.platform.website.description'),
    },
    {
      key: 'oss',
      // OSS配置标题
      label: $t('system.platform.oss.title'),
      // OSS配置描述
      description: $t('system.platform.oss.description'),
    },
    {
      key: 'ai',
      // AI配置标题
      label: $t('system.platform.ai.title'),
      // AI配置描述
      description: $t('system.platform.ai.description'),
      // 可见需 AI 配置查看权限
      perm: PermCodes.System.AiConfig.VIEW,
    },
    {
      key: 'mail',
      // 邮件配置标题
      label: $t('system.platform.mail.title'),
      // 邮件配置描述
      description: $t('system.platform.mail.description'),
    },
    {
      key: 'sensitive-word',
      // 敏感词策略标题
      label: $t('system.sensitiveWord.config.title'),
      // 敏感词策略描述
      description: $t('system.sensitiveWord.config.description'),
    },
    {
      key: 'mqtt',
      // MQTT 接入配置标题
      label: $t('system.platform.mqtt.title'),
      // MQTT 接入配置描述
      description: $t('system.platform.mqtt.description'),
      // 头部长说明(地址随设备激活下发到 APP)
      headerDescription: $t('system.platform.mqtt.headerDescription'),
    },
    {
      key: 'dev-debug',
      // 开发调试标题
      label: $t('system.platform.devDebug.title'),
      // 开发调试描述
      description: $t('system.platform.devDebug.description'),
      // 开发调试头部长描述(生产只读口径)
      headerDescription: $t('system.platform.devDebug.headerDescription'),
      // 开发调试查看权限(与后端查询权限一致, 编辑入口另由 MANAGE 控制)
      perm: PermCodes.System.PlatformConfig.VIEW,
    },
  ];

  // 当前用户可见页签(AI 配置页签需 system:ai-config:view)
  const visibleTabs = computed(() => tabs.filter((tab) => !tab.perm || hasPermission(tab.perm)));

  // 页签激活与 ?tab= 双向同步(默认回退首个可见页签「端点配置」, 基础配置优先)
  const { activeKey, handleTabChange } = useQueryTab(() => visibleTabs.value.map((tab) => tab.key));

  // 分组级编辑守卫(子组件型: 编辑态由各表单分组子组件透出, 切分组即销毁, 确认后无需回填)
  const { guardTabChange } = useEditingGuard(activeKey, {
    isEditing: () => !!subForm.value?.isEditing,
  });

  // 当前激活 tab(key 异常时回退首个可见页签), 标题/描述常驻右栏 header
  const activeTab = computed(() => {
    return (
      visibleTabs.value.find((tab) => tab.key === activeKey.value) ??
      visibleTabs.value[0] ??
      tabs[0]!
    );
  });

  // 编辑/保存权限: AI 页签需 AI 配置管理权限, 其余页签需平台配置管理权限
  const canEdit = computed(() =>
    activeKey.value === 'ai'
      ? hasPermission(PermCodes.System.AiConfig.MANAGE)
      : hasPermission(PermCodes.System.PlatformConfig.MANAGE),
  );

  // 配置检查未完成项(页签侧状态点用; 加载失败时保持 undefined, 不展示状态点)
  const checkItems = ref<ConfigCheckItem[]>();

  // 本页菜单 path(后端 routeName 存菜单 path 而非组件名, 见 config-check.api 注释)
  const PLATFORM_ROUTE_NAME = '/system/config/platform';

  /** 页签 key → 该页签的未配置项(routeName 匹配本页且 routeQuery.tab 指向该页签) */
  const tabCheckItemMap = computed(() => {
    const map: Record<string, ConfigCheckItem> = {};
    for (const item of checkItems.value ?? []) {
      if (item.routeName === PLATFORM_ROUTE_NAME && item.routeQuery?.tab) {
        map[item.routeQuery.tab] = item;
      }
    }
    return map;
  });

  onMounted(() => {
    ConfigCheckApi.items()
      .then(({ data }) => {
        checkItems.value = data.items;
      })
      .catch(() => {
        // 状态点为辅助信息, 拉取失败保持缺省不展示
        checkItems.value = undefined;
      });
  });
</script>

<template>
  <PageShell
    :title="activeTab.label"
    :description="activeTab.headerDescription ?? activeTab.description"
    :tags="subForm?.summaryTags ?? []"
  >
    <!-- 配置页外壳: 左右栏各自内部滚动, 右栏 header(标题/描述/操作按钮)常驻 -->
    <!-- 左栏: 分组导航 -->
    <template #nav>
      <!-- 平台配置标题 -->
      <div class="config-nav__title">{{ $t('system.platform.common.title') }}</div>
      <!-- 平台配置描述 -->
      <div class="config-nav__desc">{{ $t('system.platform.common.description') }}</div>

      <div class="config-tab-list">
        <button
          v-for="tab in visibleTabs"
          :key="tab.key"
          type="button"
          class="config-tab-item"
          :class="{ 'config-tab-item--active': activeKey === tab.key }"
          @click="guardTabChange(tab.key, handleTabChange)"
        >
          <div class="config-tab-item__label">
            {{ tab.label }}
            <!-- 配置状态点: 橙=该页签存在未配置项(悬停展示标题), 绿=已配置(未启用类配置不产生检查项, 统一绿点) -->
            <span
              v-if="tabCheckItemMap[tab.key]"
              class="config-tab-item__dot bg-warning"
              :title="$t(tabCheckItemMap[tab.key]!.titleKey)"
            ></span>
            <span v-else-if="checkItems" class="config-tab-item__dot bg-success"></span>
          </div>
          <div class="config-tab-item__desc">{{ tab.description }}</div>
        </button>
      </div>
    </template>

    <!-- 右上操作区: 测试连接/编辑/取消/保存按钮常驻 -->
    <template v-if="subForm" #actions>
      <!-- 测试连接/测试发送: 验证类操作, 编辑态与只读态均可用 -->
      <a-button
        v-if="subForm.handleCheck && subForm.checkText"
        :loading="subForm.checking"
        @click="subForm.handleCheck?.()"
      >
        {{ subForm.checkText }}
      </a-button>
      <!-- 非编辑状态: 显示编辑按钮(按页签所需 manage 权限) -->
      <template v-if="!subForm.isEditing">
        <a-button v-if="canEdit" type="primary" @click="subForm.handleEdit()">
          {{ $t('common.edit') }}
        </a-button>
      </template>
      <!-- 编辑状态: 显示取消和保存按钮 -->
      <template v-else>
        <a-button @click="subForm.handleCancel()">{{ $t('common.cancel') }}</a-button>
        <a-button v-if="canEdit" type="primary" :loading="subForm.saving" @click="subForm.handleSave()">
          {{ $t('common.save') }}
        </a-button>
      </template>
    </template>

    <UrlConfigForm v-if="activeKey === 'url'" ref="subForm" />
    <WebsiteConfigForm v-if="activeKey === 'website'" ref="subForm" />
    <OssConfigForm v-if="activeKey === 'oss'" ref="subForm" />
    <AiConfigForm v-if="activeKey === 'ai'" ref="subForm" />
    <MailConfigForm v-if="activeKey === 'mail'" ref="subForm" />
    <SensitiveWordConfigForm v-if="activeKey === 'sensitive-word'" ref="subForm" />
    <MqttConfigForm v-if="activeKey === 'mqtt'" ref="subForm" />
    <DevDebugConfigForm v-if="activeKey === 'dev-debug'" ref="subForm" />
  </PageShell>
</template>

<style scoped>
  /* 页签配置状态点(6px 圆点, 颜色走主题语义色) */
  .config-tab-item__dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 6px;
    border-radius: 9999px;
    vertical-align: middle;
  }
</style>
