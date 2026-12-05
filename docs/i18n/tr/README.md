# Git Revision Graph

[İngilizce belgeler](../../../README.md) · [1.8.0 sürüm notları](1.8.0.md)

Git Revision Graph dalları, etiketleri ve birleştirme geçmişini etkileşimli bir grafikte gösterir. Grafikten revizyonları karşılaştırabilir ve değişiklikleri VS Code’un yerleşik fark düzenleyicisinde açabilirsiniz.

## Başlarken

1. [Git Revision Graph](https://marketplace.visualstudio.com/items?itemName=rodriguesvali.git-revision-graph) uzantısını yükleyin. VS Code 1.100.0 veya üzeri, Git ve etkin yerleşik Git uzantısı gerekir.
2. Git deposu içeren bir klasörü açın ve Kaynak Denetimi araç çubuğundan **Git revizyon grafiğini göster** komutunu seçin.
3. İşlemleri görmek için bir revizyon seçin. İki revizyonu karşılaştırmak için Ctrl veya Cmd tuşuna basılı tutarak ikisine de tıklayın.

## Karşılaştırma ve geçmiş

- **Çalışma ağacıyla karşılaştır** seçilen revizyonu geçerli çalışma ağacıyla karşılaştırır. Sonuçlardan dosya bazında değişiklikleri açabilirsiniz. Filtre veya seçimden bağımsız olarak karşılaştırmanın tamamı yama dosyasına aktarılır.
- Grafik bağlam menüsündeki **Geçmişi göster**, seçilen aralığın geçmişini ve her commit’te değişen dosyaları gösterir. Grafik yakın geçmişin sınırlı bir bölümünü yükler.

## Dil ve iş akışı yönetimi

Görüntüleme dilini komut paletindeki **Configure Display Language** komutuyla değiştirin. Varsayılan dil İngilizcedir. Çevirisi henüz bulunmayan iletiler İngilizce gösterilir.

İsteğe bağlı **İş akışı yönetimi** özelliğini grafik üzerindeki **Görünüm** menüsünden depo bazında etkinleştirebilirsiniz. Dalı oluşturmadan önce adını ve işlem önizlemesini kontrol edebilirsiniz. Karşılaştırmanın yapay zekâ özeti, istendiğinde kullanılabilir bir GitHub Copilot modeliyle oluşturulur.
