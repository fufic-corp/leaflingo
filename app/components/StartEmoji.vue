<template>
    <!-- Место под смайлик стартового экрана: треть ширины и треть высоты
         родителя. Проценты по высоте работают, только если высота родителя
         задана (в TaskStartGate он absolute inset-0).
         Смайлик передаётся слотом и вписывается в рамку
         (для img/svg: class="h-full w-full object-contain"). -->
    <div
        class="flex h-1/3 w-1/3 shrink-0 items-center justify-center"
        :class="{ 'rounded-3xl bg-emerald-50': !$slots.default }"
        aria-hidden="true"
    >
        <slot />
    </div>
</template>
