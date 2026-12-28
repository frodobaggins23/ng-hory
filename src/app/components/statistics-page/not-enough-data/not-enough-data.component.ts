import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { InterimProgressCardComponent } from '../stats-card/interim-progress-card.component';
import { IconComponent } from '../../icon/icon.component';
import { ElevationPipe } from '../../../pipes/elevation.pipe';
import { InterimStats } from '../statistics-page.utils';
import { getCurrentYear } from '../../../utils';

@Component({
  selector: 'app-statistics-not-enough-data',
  imports: [InterimProgressCardComponent, IconComponent, ElevationPipe],
  templateUrl: './not-enough-data.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './not-enough-data.component.scss',
})
export class NotEnoughDataComponent {
  @Input() stats: InterimStats = { totalClimbs: 0, totalElevationGain: 0 };

  currentYear: number;

  constructor() {
    this.currentYear = getCurrentYear();
  }
}
