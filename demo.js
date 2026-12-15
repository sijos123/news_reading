import { demoContext } from './demo-context.js?v=3e86cdfe8240';

const topics = {
  Global: [
    ['The cities redesigning life after dark', 'Night transit', 'Later rail and bus departures give evening workers a predictable route home.', 'Street lighting', 'Planners are testing softer lighting near sidewalks and more even lighting around stations.', 'Night-time economy', 'Later transport lets independent venues schedule events without assuming that every visitor drives.'],
    ['A second life for old railway stations', 'Public spaces', 'Former ticket halls are becoming libraries and shared workspaces.', 'Restoration', 'Conservation teams are prioritizing repairable materials.', 'Access', 'New ramps are making platforms easier to reach.'],
    ['How coastal towns are making room for water', 'Wetlands', 'Restored wetlands can absorb water during seasonal flooding.', 'Coastal planning', 'Local plans identify low ground where construction can be redirected.', 'Maintenance', 'Teams track sediment and plant growth after storms.'],
    ['A quieter approach to busy city streets', 'Street design', 'Narrower travel lanes can give pedestrians more room at crossings.', 'Deliveries', 'Timed loading zones give shops predictable delivery windows.', 'Noise', 'Monitoring compares average sound levels at different times of day.'],
    ['What a heat-ready neighborhood looks like', 'Shade', 'Young trees need years of care before they shade entire sidewalks.', 'Cooling centers', 'Libraries and community halls can extend their hours on hot days.', 'Transit', 'Covered stops make long waits more tolerable.'],
    ['The case for reviving local ferry routes', 'Ferries', 'Short waterfront routes can connect neighborhoods separated by road detours.', 'Tickets', 'Integrated fares make it easier to switch between a ferry and a bus.', 'Weather', 'Seasonal operation can help agencies test demand before expanding.'],
    ['Community gardens become neighborhood classrooms', 'Gardens', 'Volunteers teach planting and composting in shared plots.', 'Schools', 'Teachers can use garden visits to study soil and biodiversity.', 'Access', 'Raised planters give more visitors a way to participate.']
  ],
  Tech: [
    ['The small devices bringing AI closer to home', 'On-device AI', 'Smaller models can handle some tasks directly on laptops and phones.', 'Privacy', 'Doing more work locally can reduce how often data leaves a device.', 'Battery life', 'Running models efficiently matters as much as model accuracy for mobile devices.'],
    ['Why repairable laptops are getting another look', 'Modular parts', 'Replaceable ports can extend the useful life of a laptop.', 'Documentation', 'Repair guides help owners identify compatible components.', 'Trade-offs', 'Modular cases can be slightly thicker than sealed alternatives.'],
    ['What happens when robots leave the lab', 'Robotics', 'A warehouse floor exposes robots to obstacles that controlled tests can miss.', 'Supervision', 'People still handle unusual situations and verify recoveries.', 'Measurements', 'Operators track downtime alongside speed.'],
    ['The unglamorous work behind faster websites', 'Images', 'Sending smaller images reduces download times on slow connections.', 'Rendering', 'Pages can show the most important content before loading optional controls.', 'Testing', 'Real-device tests can reveal problems that desktop benchmarks overlook.'],
    ['A better way to measure home energy', 'Smart meters', 'Frequent readings show how demand changes throughout the day.', 'Dashboards', 'Simple charts help households connect usage patterns to routines.', 'Privacy', 'Energy data can reveal when residents are likely to be home.'],
    ['Why local-first apps are returning', 'Offline access', 'Keeping a local copy makes an app usable when connectivity drops.', 'Sync', 'Concurrent edits make conflict resolution a design concern.', 'Ownership', 'Portable file formats make it easier to move data between tools.'],
    ['What satellite mapping can tell us about farms', 'Sensing', 'Repeated imagery can show changes in crop coverage over a growing season.', 'Ground checks', 'Field visits help distinguish irrigation changes from imaging artifacts.', 'Timing', 'Cloud cover still affects when useful imagery can be collected.']
  ],
  Finance: [
    ['Where the next wave of clean energy money is going', 'Grid storage', 'Developers are pairing renewable generation with storage to serve demand after sunset.', 'Financing', 'Long-term contracts can make infrastructure revenue more predictable.', 'Transmission', 'New projects often depend on getting a timely connection to the grid.'],
    ['How neighborhood shops rethink inventory', 'Inventory', 'Smaller orders can help retailers respond to changing demand.', 'Suppliers', 'Shorter lead times make it easier to replenish popular products.', 'Cash flow', 'Unsold stock ties up funds that could cover other expenses.'],
    ['What makes a transit budget work', 'Funding', 'Agencies often combine fare revenue with public grants.', 'Maintenance', 'Routine repair spending helps keep vehicles in service.', 'Planning', 'Multi-year forecasts make replacement costs easier to predict.'],
    ['The economics of public charging stations', 'Charging', 'Station usage is influenced by nearby housing and parking.', 'Power costs', 'Peak demand charges can affect station operating costs.', 'Pricing', 'Clear prices help drivers compare charging options before plugging in.'],
    ['Why some businesses are shortening supply chains', 'Sourcing', 'Nearby suppliers can make deliveries easier to coordinate.', 'Resilience', 'Using multiple vendors reduces reliance on any single route.', 'Costs', 'Shorter routes do not always outweigh differences in production costs.'],
    ['How libraries plan for digital lending', 'Licensing', 'E-book contracts can limit how many readers borrow a title at once.', 'Budgets', 'Libraries divide spending between new releases and long-term collections.', 'Access', 'Lending dashboards can help staff spot long waits for popular books.'],
    ['What keeps neighborhood markets affordable', 'Market fees', 'Stall fees help cover shared services such as cleaning and security.', 'Seasonal supply', 'Local harvests can change the range of products available each week.', 'Transport', 'Shared delivery routes can help small vendors manage travel costs.']
  ],
  Sports: [
    ['Inside the changing rhythm of distance running', 'Pacing', 'Training sessions use measured efforts to develop a reliable race pace.', 'Recovery', 'Easy days give runners time to adjust to harder sessions.', 'Race strategy', 'Course elevation and weather can change how runners distribute their effort.'],
    ['Why neighborhood courts matter', 'Public courts', 'Free outdoor courts make regular play easier to arrange.', 'Scheduling', 'Shared calendars can balance casual use and organized leagues.', 'Maintenance', 'Resurfacing and drainage keep courts playable after rain.'],
    ['How teams are reviewing game footage', 'Video analysis', 'Coaches use short clips to review movements that are hard to see from the sideline.', 'Feedback', 'Specific examples help players connect a correction to a decision.', 'Privacy', 'Youth programs need to decide who can access recordings.'],
    ['Designing sports grounds for hotter days', 'Shade', 'Covered seating makes exposed stadiums easier to use on warm days.', 'Water access', 'Many facilities add refill points near practice areas.', 'Scheduling', 'Early or late sessions can avoid the warmest part of the day.'],
    ['How a cycling race gets its route', 'Course design', 'Organizers consider surfaces, elevation, and the number of sharp turns.', 'Logistics', 'Marshals and barriers help separate riders from traffic.', 'Spectators', 'Good viewing areas should be reachable without crossing the course.'],
    ['The work behind a smooth match day', 'Operations', 'Venues coordinate transport, ticket scanning, and staffing.', 'Queues', 'Signs help spectators select the right entrance before joining a line.', 'Access', 'Step-free routes should be checked in advance.'],
    ['Why climbing gyms are changing their routes', 'Route setting', 'Setters combine different holds to create distinct movements.', 'Grading', 'Test climbers compare each route to others at the same difficulty.', 'Rotation', 'Frequent resets give regular climbers new problems to try.']
  ]
};

const images = {
  Global: '1542051841857-5f90071e7989',
  Tech: '1518770660439-4636190af475',
  Finance: '1508514177221-188b1cf16e9d',
  Sports: '1552674605-db6ffd4facb5'
};
const sources = { Global: 'City Desk', Tech: 'Field Notes', Finance: 'Market Desk', Sports: 'The Sports Desk' };

export const demoArticles = Object.values(topics)[0].flatMap((_, round) =>
  Object.entries(topics).map(([category, stories], index) => {
    const [title, first, detail, second, context, third, outlook] = stories[round];
    const extra = demoContext[category][round];
    return {
      id: 'demo-' + category.toLowerCase() + '-' + (round + 1),
      title, category, source: sources[category], description: detail, url: null,
      image: 'https://images.unsplash.com/photo-' + images[category] + '?auto=format&fit=crop&w=1200&q=82',
      publishedAt: new Date(Date.UTC(2026, 11, 14, 19 - round * 4 - index)).toISOString(),
      sections: [
        { heading: first, text: detail + ' ' + extra[0] },
        { heading: second, text: context + ' ' + extra[1] },
        { heading: third, text: outlook + ' ' + extra[2] }
      ],
      demo: true
    };
  })
);
