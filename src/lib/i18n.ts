export type Locale = 'km' | 'en';

export interface Translations {
  nav: {
    home: string;
    promos: string;
    catalog: string;
    support: string;
    history: string;
    login: string;
    profile: string;
    wallet: string;
    deposit: string;
  };
  promo: {
    discountPrefix: string;
    copied: string;
    prev: string;
    next: string;
    slideAria: (n: number) => string;
  };
  catalog: {
    heading: string;
    subheading: string;
    searchPlaceholder: string;
    all: string;
    inStock: string;
    outOfStock: string;
    catGames: string;
    catProApps: string;
    catBoost: string;
    catGiftCards: string;
    catMembership: string;
    packagesCount: (n: number) => string;
    startingFrom: string;
    buyNow: string;
    notify: string;
    notified: string;
    emptyTitle: string;
    emptyDesc: string;
    showAll: string;
    stockMenuAria: string;
    catMenuAria: string;
  };
  topup: {
    backToStore: string;
    backToGames: string;
    stepSelect: string;
    stepPay: string;
    stepReceipt: string;
    choosePackage: string;
    chooseDuration: string;
    fixedYearlyNote: string;
    boostLinkNote: string;
    enterAccount: string;
    verifyIdBtn: string;
    verifyApiNote: string;
    quantity: string;
    promoLabel: string;
    promoPlaceholder: string;
    applyPromo: string;
    savedText: (code: string, amount: string) => string;
    subtotal: string;
    discount: string;
    total: string;
    proceedPay: string;
    selectMethod: string;
    walletOptionName: string;
    walletBalanceLabel: string;
    walletInsufficient: string;
    depositNow: string;
    scanPrompt: string;
    payBtn: string;
    cancelBtn: string;
    confirmPaidBtn: string;
    qrOverlayTitle: string;
    qrScanHint: string;
    editOrder: string;
    confirmPay: string;
    orderSuccess: string;
    orderSuccessSub: string;
    orderIdLabel: string;
    copy: string;
    copied: string;
    itemLabel: string;
    packageLabel: string;
    accountLabel: string;
    buyerLabel: string;
    dateTimeLabel: string;
    methodLabel: string;
    paidTotal: string;
    credentialsTitle: string;
    credentialsDemoBadge: string;
    emailLabel: string;
    passwordLabel: string;
    viewHistory: string;
    continueShopping: string;
    safeNote: string;
    duckGreeting: string;
  };
  auth: {
    title: string;
    subtitle: string;
    googleBtn: string;
    telegramBtn: string;
    telegramNote: string;
    telegramHandleLabel: string;
    telegramHandlePlaceholder: string;
    telegramNameLabel: string;
    telegramNamePlaceholder: string;
    telegramSubmit: string;
    backToProviders: string;
    signingIn: string;
    signOut: string;
    errorPopup: string;
  };
  profile: {
    backToStore: string;
    title: string;
    subtitle: string;
    walletTitle: string;
    availableBalance: string;
    depositBtn: string;
    adminPanelBtn: string;
    ordersCountLabel: string;
    transactionsTitle: string;
    noTransactions: string;
    recentOrdersTitle: string;
    noOrders: string;
    depositMenuTitle: string;
    depositMenuSub: string;
    chooseAmount: string;
    customAmount: string;
    chooseBank: string;
    confirmDeposit: string;
    depositSuccess: (amount: string) => string;
    depositTxDesc: (method: string) => string;
    providerGoogle: string;
    providerTelegram: string;
  };
  admin: {
    title: string;
    subtitle: string;
    backToProfile: string;
    tabProducts: string;
    tabSite: string;
    tabOrders: string;
    addProduct: string;
    editProduct: string;
    saveProduct: string;
    deleteProduct: string;
    cancel: string;
    resetDefaults: string;
    uploadImage: string;
    imageHint: string;
    redIceHint: string;
    whiteIceHint: string;
    bannersTitle: string;
    footerTitle: string;
    saveSiteBtn: string;
    savedToast: string;
    noOrders: string;
  };
  support: {
    heading: string;
    subheading: string;
    fastTitle: string;
    fastDesc: string;
    safeTitle: string;
    safeDesc: string;
    helpTitle: string;
    helpDesc: string;
    footerTag: string;
    contactTelegram: string;
    onlyAcceptedLabel: string;
    hours: string;
  };
  history: {
    title: string;
    emptyTitle: string;
    emptyDesc: string;
    confirmed: string;
    clearAll: string;
  };
  toasts: {
    alertAdded: (title: string) => string;
    alertRemoved: (title: string) => string;
    historyCleared: string;
    loginSuccess: (name: string) => string;
    logoutSuccess: string;
  };
}

export const COPY: Record<Locale, Translations> = {
  km: {
    nav: {
      home: 'ទំព័រដើម',
      promos: 'ប្រូម៉ូសិន',
      catalog: 'ទំនិញ',
      support: 'ជំនួយ',
      history: 'ប្រវត្តិទិញ',
      login: 'ចូលគណនី',
      profile: 'គណនី',
      wallet: 'កាបូបលុយ',
      deposit: 'ដាក់ប្រាក់',
    },
    promo: {
      discountPrefix: 'ចុះតម្លៃ',
      copied: 'បានចម្លង',
      prev: 'ផ្ទាំងមុន',
      next: 'ផ្ទាំងបន្ទាប់',
      slideAria: (n) => `មើលផ្ទាំងប្រូម៉ូសិនទី ${n}`,
    },
    catalog: {
      heading: 'បញ្ជីទំនិញបញ្ចូលពេជ្រ & កម្មវិធីប្រូ',
      subheading: 'ចុចលើទំនិញណាមួយ ដើម្បីបើកម៉ឺនុយ Top Up ពេញទំព័រ។ ស៊ុមក្រហមពិសេស = បញ្ចុះតម្លៃចាប់ពី 15%។',
      searchPlaceholder: 'ស្វែងរកហ្គេម កម្មវិធីប្រូ ឬបូស...',
      all: 'ទាំងអស់',
      inStock: 'មានស្តុប',
      outOfStock: 'អស់ស្តុប',
      catGames: 'ហ្គេម',
      catProApps: 'កម្មវិធីប្រូ',
      catBoost: 'បូស TikTok',
      catGiftCards: 'កាតកាដូ',
      catMembership: 'សមាជិក',
      packagesCount: (n) => `${n} កញ្ចប់`,
      startingFrom: 'តម្លៃចាប់ពី',
      buyNow: 'ទិញឥឡូវ',
      notify: 'ជូនដំណឹង',
      notified: 'បានកត់ត្រា',
      emptyTitle: 'រកមិនឃើញទំនិញដែលត្រូវគ្នាទេ',
      emptyDesc: 'សូមសាកល្បងប្តូរម៉ឺនុយស្តុប ឬសម្អាតពាក្យស្វែងរក។',
      showAll: 'បង្ហាញទាំងអស់',
      stockMenuAria: 'ម៉ឺនុយស្ថានភាពស្តុប',
      catMenuAria: 'ប្រភេទទំនិញ',
    },
    topup: {
      backToStore: 'ត្រឡប់ក្រោយ',
      backToGames: 'រើសទំនិញផ្សេងទៀត',
      stepSelect: '1. ជ្រើសរើសកញ្ចប់',
      stepPay: '2. ទូទាត់ប្រាក់',
      stepReceipt: '3. បង្កាន់ដៃ',
      choosePackage: 'ជ្រើសរើសកញ្ចប់',
      chooseDuration: 'ជ្រើសរើសរយៈពេល (ខែ)',
      fixedYearlyNote: 'កញ្ចប់ទិញដាច់ 1 ឆ្នាំពេញ (មិនបាច់ជ្រើសរើសខែ)',
      boostLinkNote: 'ដាក់ Link គណនី ឬ @username TikTok (សូមបើក Public មុនបញ្ជាទិញ)',
      enterAccount: 'បញ្ចូលព័ត៌មានគណនី',
      verifyIdBtn: 'ឆែកឈ្មោះ ID',
      verifyApiNote: 'កំពុងប្រើ Format Check — ការទាញឈ្មោះពិតពីគ្រប់ហ្គេមត្រូវភ្ជាប់ Merchant API Key លើ Backend។',
      quantity: 'ចំនួនកញ្ចប់',
      promoLabel: 'កូដបញ្ចុះតម្លៃ (SAKURA10 / PINK20)',
      promoPlaceholder: 'បញ្ចូលកូដ',
      applyPromo: 'ប្រើកូដ',
      savedText: (code, amount) => `បានប្រើកូដ ${code} · សន្សំ ${amount}`,
      subtotal: 'តម្លៃដើម',
      discount: 'បញ្ចុះតម្លៃ',
      total: 'សរុបត្រូវទូទាត់',
      proceedPay: 'បន្តទៅទូទាត់',
      selectMethod: 'ជ្រើសរើសវិធីទូទាត់ប្រាក់ (ABA & KHQR)',
      walletOptionName: 'កាត់ពីកាបូបលុយ Sakura',
      walletBalanceLabel: 'សមតុល្យបច្ចុប្បន្ន',
      walletInsufficient: 'សមតុល្យមិនគ្រប់ទេ — សូមដាក់ប្រាក់បន្ថែម ឬជ្រើស ABA KHQR',
      depositNow: 'ដាក់ប្រាក់បន្ថែម',
      scanPrompt: 'ចុចប៊ូតុង «បង់ប្រាក់» ខាងក្រោម ដើម្បីបង្ហាញ QR សម្រាប់ស្កេនទូទាត់។',
      payBtn: 'បង់ប្រាក់',
      cancelBtn: 'Cancel',
      confirmPaidBtn: 'បញ្ជាក់បង់រួច',
      qrOverlayTitle: 'ស្កេន QR ដើម្បីទូទាត់',
      qrScanHint: 'ស្កេនកូដ QR ខាងក្រោម · អូសម៉ៅ ឬប៉ះអេក្រង់ដើម្បីលេងរលកផ្សែង។',
      editOrder: 'កែប្រែកញ្ចប់',
      confirmPay: 'បញ្ជាក់ការទូទាត់',
      orderSuccess: 'បញ្ជាទិញបានជោគជ័យ',
      orderSuccessSub: 'សូមរក្សាទុកបង្កាន់ដៃខាងក្រោមសម្រាប់ផ្ទៀងផ្ទាត់។',
      orderIdLabel: 'លេខបញ្ជាទិញ',
      copy: 'ចម្លង',
      copied: 'បានចម្លង',
      itemLabel: 'ទំនិញ',
      packageLabel: 'កញ្ចប់',
      accountLabel: 'គណនី / Link',
      buyerLabel: 'អ្នកបញ្ជាទិញ',
      dateTimeLabel: 'កាលបរិច្ឆេទ & ម៉ោង',
      methodLabel: 'វិធីទូទាត់',
      paidTotal: 'ទឹកប្រាក់សរុប',
      credentialsTitle: 'ព័ត៌មានគណនី / លីងកម្មវិធីប្រូ (ចុចបើក ឬចម្លងបាន)',
      credentialsDemoBadge: 'រួចរាល់',
      emailLabel: 'Gmail គណនី',
      passwordLabel: 'Password',
      viewHistory: 'មើលប្រវត្តិទិញ',
      continueShopping: 'រើសទំនិញផ្សេងទៀត',
      safeNote: 'សុវត្ថិភាពខ្ពស់ · ABA & KHQR',
      duckGreeting: 'សួស្តី! ជ្រើសកញ្ចប់ស្អាតៗខាងក្រោមណា',
    },
    auth: {
      title: 'ចូលគណនី / ចុះឈ្មោះ',
      subtitle: 'ចូលគណនីដើម្បីគ្រប់គ្រង Profile កាបូបលុយ និងប្រវត្តិទិញ។',
      googleBtn: 'ចូលជាមួយ Gmail (Google)',
      telegramBtn: 'ចូលជាមួយ Telegram',
      telegramNote: 'ការចូល Telegram បច្ចុប្បន្នជាមុខងារភ្ជាប់ឈ្មោះគណនី Demo ក្នុងកម្មវិធី។',
      telegramHandleLabel: 'Telegram Username',
      telegramHandlePlaceholder: 'ឧទាហរណ៍ @sakura_member',
      telegramNameLabel: 'ឈ្មោះបង្ហាញ',
      telegramNamePlaceholder: 'ឈ្មោះរបស់អ្នក',
      telegramSubmit: 'ភ្ជាប់គណនី Telegram',
      backToProviders: 'ជ្រើសវិធីផ្សេង',
      signingIn: 'កំពុងភ្ជាប់គណនី...',
      signOut: 'ចាកចេញ',
      errorPopup: 'មិនអាចបើកផ្ទាំងចូល Gmail បានទេ។ សូមអនុញ្ញាត Popup រួចសាកម្តងទៀត។',
    },
    profile: {
      backToStore: 'ត្រឡប់ទៅទំព័រដើម',
      title: 'គណនីរបស់ខ្ញុំ',
      subtitle: 'គ្រប់គ្រងសមតុល្យកាបូបលុយ ការដាក់ប្រាក់ និងប្រវត្តិបញ្ជាទិញ។',
      walletTitle: 'កាបូបលុយ Sakura',
      availableBalance: 'សមតុល្យអាចប្រើបាន',
      depositBtn: 'ដាក់ប្រាក់ចូលកាបូប',
      adminPanelBtn: 'គ្រប់គ្រងហាង (Admin)',
      ordersCountLabel: 'ការបញ្ជាទិញសរុប',
      transactionsTitle: 'ប្រវត្តិប្រតិបត្តិការកាបូបលុយ',
      noTransactions: 'មិនទាន់មានប្រតិបត្តិការដាក់ប្រាក់ ឬកាត់ប្រាក់នៅឡើយទេ។',
      recentOrdersTitle: 'ប្រវត្តិបញ្ជាទិញថ្មីៗ',
      noOrders: 'មិនទាន់មានប្រវត្តិទិញនៅឡើយទេ។',
      depositMenuTitle: 'ដាក់ប្រាក់ចូលកាបូប',
      depositMenuSub: 'ជ្រើសរើសចំនួនទឹកប្រាក់ និងទូទាត់តាម ABA ឬ KHQR។',
      chooseAmount: 'ជ្រើសរើសចំនួនទឹកប្រាក់',
      customAmount: 'ឬបញ្ចូលចំនួនផ្ទាល់ខ្លួន ($)',
      chooseBank: 'ជ្រើសរើស ABA ឬ KHQR',
      confirmDeposit: 'បញ្ជាក់ការដាក់ប្រាក់',
      depositSuccess: (amount) => `បានដាក់ប្រាក់ ${amount} ចូលកាបូបដោយជោគជ័យ`,
      depositTxDesc: (method) => `ដាក់ប្រាក់តាម ${method.toUpperCase()}`,
      providerGoogle: 'គណនី Gmail',
      providerTelegram: 'គណនី Telegram',
    },
    admin: {
      title: 'ផ្ទាំងគ្រប់គ្រងហាង',
      subtitle: 'មើលឃើញតែគណនី Gmail ដែលបានអនុញ្ញាតប៉ុណ្ណោះ។',
      backToProfile: 'ត្រឡប់ទៅគណនី',
      tabProducts: 'ទំនិញ & ស្តុប',
      tabSite: 'ផ្ទាំង & ការកំណត់',
      tabOrders: 'ការបញ្ជាទិញ',
      addProduct: 'បន្ថែមទំនិញថ្មី',
      editProduct: 'កែប្រែទំនិញ',
      saveProduct: 'រក្សាទុកទំនិញ',
      deleteProduct: 'លុប',
      cancel: 'បោះបង់',
      resetDefaults: 'កំណត់ដើមវិញ',
      uploadImage: 'ជ្រើសរូបពីទូរសព្ទ/កុំព្យូទ័រ',
      imageHint: 'រក្សាភាពច្បាស់ HD (WebP) ដោយស្វ័យប្រវត្តិ និងសមស្របសម្រាប់ទំហំទិន្នន័យ។',
      redIceHint: '≥ 15% = ស៊ុមក្រហមពិសេស',
      whiteIceHint: '0–14% = ស៊ុមសធម្មតា',
      bannersTitle: 'រូបភាពផ្សព្វផ្សាយ (បដាធំ)',
      footerTitle: 'ព័ត៌មានខាងក្រោម & Telegram',
      saveSiteBtn: 'រក្សាទុកការកំណត់',
      savedToast: 'បានរក្សាទុកការផ្លាស់ប្តូរ',
      noOrders: 'មិនទាន់មានការបញ្ជាទិញនៅឡើយទេ។',
    },
    support: {
      heading: 'ហេតុអ្វីអតិថិជនជ្រើសរើស Sakura TopUp',
      subheading: 'ទូទាត់ងាយស្រួល សុវត្ថិភាពខ្ពស់ ជាមួយ ABA និង KHQR Bakong តែប៉ុណ្ណោះ។',
      fastTitle: 'បញ្ចូលរហ័ស 1–3 នាទី',
      fastDesc: 'ក្រោយពីបញ្ជាក់ការទូទាត់ ប្រព័ន្ធនឹងរៀបចំបញ្ជូនពេជ្រ ឬគណនីប្រូភ្លាមៗ។',
      safeTitle: 'សុវត្ថិភាព និងតម្លាភាព',
      safeDesc: 'មានបង្កាន់ដៃលម្អិតរាល់ការទិញ បង្ហាញឈ្មោះអ្នកទិញ ម៉ោង និងវិធីទូទាត់។',
      helpTitle: 'ជំនួយអតិថិជនរាល់ថ្ងៃ',
      helpDesc: 'ម៉ោងធ្វើការ 08:00 ព្រឹក ដល់ 11:30 យប់ តាម Telegram ផ្ទាល់។',
      footerTag: 'បញ្ចូលពេជ្រហ្គេម កម្មវិធីប្រូ និងសេវាកម្មបូស',
      contactTelegram: 'ទាក់ទង Telegram',
      onlyAcceptedLabel: 'ទទួលទូទាត់',
      hours: '08:00 – 23:30',
    },
    history: {
      title: 'ប្រវត្តិទិញ',
      emptyTitle: 'មិនទាន់មានប្រវត្តិទិញនៅឡើយទេ',
      emptyDesc: 'ជ្រើសរើសហ្គេម ឬកម្មវិធីប្រូណាមួយ ដើម្បីចាប់ផ្តើមបញ្ជាទិញ។',
      confirmed: 'ជោគជ័យ',
      clearAll: 'សម្អាតប្រវត្តិទិញ',
    },
    toasts: {
      alertAdded: (title) => `បានកត់ត្រាការជូនដំណឹងពេល ${title} មានស្តុប`,
      alertRemoved: (title) => `បានបោះបង់ការជូនដំណឹងសម្រាប់ ${title}`,
      historyCleared: 'បានសម្អាតប្រវត្តិទិញរួចរាល់',
      loginSuccess: (name) => `សូមស្វាគមន៍ ${name}`,
      logoutSuccess: 'បានចាកចេញពីគណនី',
    },
  },
  en: {
    nav: {
      home: 'Home',
      promos: 'Promos',
      catalog: 'Store',
      support: 'Support',
      history: 'Orders',
      login: 'Sign In',
      profile: 'Profile',
      wallet: 'Wallet',
      deposit: 'Deposit',
    },
    promo: {
      discountPrefix: 'Save',
      copied: 'Copied',
      prev: 'Previous banner',
      next: 'Next banner',
      slideAria: (n) => `View promo banner ${n}`,
    },
    catalog: {
      heading: 'Top-Up, Pro Apps & Boost',
      subheading: 'Click any item to open the full-page menu. Red ice border = 15%+ discount.',
      searchPlaceholder: 'Search games, pro apps or boost...',
      all: 'All',
      inStock: 'In Stock',
      outOfStock: 'Out of Stock',
      catGames: 'Games',
      catProApps: 'Pro Apps',
      catBoost: 'TikTok Boost',
      catGiftCards: 'Gift Cards',
      catMembership: 'Membership',
      packagesCount: (n) => `${n} packages`,
      startingFrom: 'From',
      buyNow: 'Top Up',
      notify: 'Notify Me',
      notified: 'Saved',
      emptyTitle: 'No matching items found',
      emptyDesc: 'Try switching the stock filter or clearing your search.',
      showAll: 'Show All',
      stockMenuAria: 'Stock filter menu',
      catMenuAria: 'Product categories',
    },
    topup: {
      backToStore: 'Back',
      backToGames: 'Choose another item',
      stepSelect: '1. Select Package',
      stepPay: '2. Payment',
      stepReceipt: '3. Receipt',
      choosePackage: 'Choose a package',
      chooseDuration: 'Select duration (months)',
      fixedYearlyNote: 'Fixed 1-year purchase (no monthly selection needed)',
      boostLinkNote: 'Enter your public TikTok profile URL or @username',
      enterAccount: 'Enter account details',
      verifyIdBtn: 'Verify ID',
      verifyApiNote: 'Preview format check — live nickname lookup requires a Merchant API Key on a backend.',
      quantity: 'Quantity',
      promoLabel: 'Promo code (SAKURA10 / PINK20)',
      promoPlaceholder: 'Enter code',
      applyPromo: 'Apply',
      savedText: (code, amount) => `Applied ${code} · Saved ${amount}`,
      subtotal: 'Subtotal',
      discount: 'Discount',
      total: 'Total due',
      proceedPay: 'Continue to Pay',
      selectMethod: 'Choose payment method (ABA & KHQR)',
      walletOptionName: 'Pay with Sakura Wallet',
      walletBalanceLabel: 'Available balance',
      walletInsufficient: 'Insufficient balance — deposit more or pick ABA KHQR',
      depositNow: 'Add Funds',
      scanPrompt: 'Tap Pay below to open the QR code for scanning.',
      payBtn: 'Pay',
      cancelBtn: 'Cancel',
      confirmPaidBtn: 'Confirm Paid',
      qrOverlayTitle: 'Scan QR to Pay',
      qrScanHint: 'Scan the QR below · Move or touch anywhere for liquid ripples.',
      editOrder: 'Edit order',
      confirmPay: 'Confirm Payment',
      orderSuccess: 'Order Confirmed',
      orderSuccessSub: 'Keep this receipt for reference and order tracking.',
      orderIdLabel: 'Order ID',
      copy: 'Copy',
      copied: 'Copied',
      itemLabel: 'Product',
      packageLabel: 'Package',
      accountLabel: 'Account / Link',
      buyerLabel: 'Buyer',
      dateTimeLabel: 'Date & Time',
      methodLabel: 'Payment',
      paidTotal: 'Total Paid',
      credentialsTitle: 'Pro App Account Credentials',
      credentialsDemoBadge: 'Demo Preview',
      emailLabel: 'Account Gmail',
      passwordLabel: 'Password',
      viewHistory: 'View Orders',
      continueShopping: 'Browse More',
      safeNote: 'Safe checkout · ABA & KHQR',
      duckGreeting: 'Hi! Pick your package below',
    },
    auth: {
      title: 'Sign In / Register',
      subtitle: 'Sign in to manage your profile, wallet balance, and order history.',
      googleBtn: 'Continue with Gmail (Google)',
      telegramBtn: 'Continue with Telegram',
      telegramNote: 'Telegram sign-in uses a demo profile handle inside this preview.',
      telegramHandleLabel: 'Telegram Username',
      telegramHandlePlaceholder: 'e.g. @sakura_member',
      telegramNameLabel: 'Display Name',
      telegramNamePlaceholder: 'Your name',
      telegramSubmit: 'Connect Telegram',
      backToProviders: 'Other sign-in options',
      signingIn: 'Signing in...',
      signOut: 'Sign Out',
      errorPopup: 'Could not open Google sign-in popup. Please allow popups and retry.',
    },
    profile: {
      backToStore: 'Back to Store',
      title: 'My Profile',
      subtitle: 'Manage your wallet balance, deposits, and order history.',
      walletTitle: 'Sakura Wallet',
      availableBalance: 'Available Balance',
      depositBtn: 'Deposit Funds',
      adminPanelBtn: 'Admin Panel',
      ordersCountLabel: 'Total Orders',
      transactionsTitle: 'Wallet Activity',
      noTransactions: 'No wallet deposits or deductions yet.',
      recentOrdersTitle: 'Recent Orders',
      noOrders: 'No orders placed yet.',
      depositMenuTitle: 'Add Funds to Wallet',
      depositMenuSub: 'Select an amount and pay via ABA or KHQR.',
      chooseAmount: 'Select amount',
      customAmount: 'Or enter custom amount ($)',
      chooseBank: 'Select ABA or KHQR',
      confirmDeposit: 'Confirm Deposit',
      depositSuccess: (amount) => `Added ${amount} to your wallet`,
      depositTxDesc: (method) => `Deposit via ${method.toUpperCase()}`,
      providerGoogle: 'Gmail Account',
      providerTelegram: 'Telegram Account',
    },
    admin: {
      title: 'Store Admin Panel',
      subtitle: 'Visible only to allowlisted verified Gmail accounts.',
      backToProfile: 'Back to Profile',
      tabProducts: 'Products & Stock',
      tabSite: 'Banners & Footer',
      tabOrders: 'Orders',
      addProduct: 'Add Product',
      editProduct: 'Edit Product',
      saveProduct: 'Save Product',
      deleteProduct: 'Delete',
      cancel: 'Cancel',
      resetDefaults: 'Reset Defaults',
      uploadImage: 'Upload image from device',
      imageHint: 'Preserves HD clarity (WebP) automatically while fitting storage limits.',
      redIceHint: '≥ 15% = Special rose border',
      whiteIceHint: '0–14% = Standard border',
      bannersTitle: 'Hero Promo Banners',
      footerTitle: 'Footer Copy & Telegram',
      saveSiteBtn: 'Save Settings',
      savedToast: 'Settings saved',
      noOrders: 'No orders recorded yet.',
    },
    support: {
      heading: 'Why Gamers Choose Sakura TopUp',
      subheading: 'Fast, secure local checkout strictly with ABA and KHQR Bakong.',
      fastTitle: 'Fast 1–3 Min Delivery',
      fastDesc: 'Once payment is confirmed, diamonds or pro app accounts are prepared right away.',
      safeTitle: 'Safe & Transparent',
      safeDesc: 'Every purchase produces a detailed receipt with buyer name, timestamp, and method.',
      helpTitle: 'Daily Support',
      helpDesc: 'Friendly help from 08:00 AM to 11:30 PM directly on Telegram.',
      footerTag: 'Game Top-Ups, Pro Apps & Boost Services',
      contactTelegram: 'Contact Telegram',
      onlyAcceptedLabel: 'Accepted Payments',
      hours: '08:00 – 23:30',
    },
    history: {
      title: 'Orders',
      emptyTitle: 'No orders yet',
      emptyDesc: 'Pick any game or pro app to place your first top-up order.',
      confirmed: 'Confirmed',
      clearAll: 'Clear History',
    },
    toasts: {
      alertAdded: (title) => `Restock alert saved for ${title}`,
      alertRemoved: (title) => `Restock alert removed for ${title}`,
      historyCleared: 'Order history cleared',
      loginSuccess: (name) => `Welcome, ${name}`,
      logoutSuccess: 'Signed out',
    },
  },
};
