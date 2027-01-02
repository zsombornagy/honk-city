# Album of screens

Every menu, and what stands on the picture while one drives, in 3 sizes next to each other. It is made for people and agents
who review the game. How the world itself looks is in the [photo album](photos.md).

**See something you do not like?** Every picture has its name below it. Double-click the name to select all of it, copy
it, and say what is wrong: "`menu_pause_phone`: the last button is cut off". Without the size at the end, `menu_pause`
means all 3 pictures of that row. Click a picture to see it bigger.

**After a change** take the pictures again. Nobody has to edit this page: it is written by the same command.

```bash
npm run screens                       # all of them
npm run screens -- menu_              # only those whose name starts like this
npm run screens -- menu_pause_phone drive_
```

- Computer: 1280 × 720
- Phone: 740 × 360
- Phone, held upright: 360 × 740

The clock, chance and everything that moves are fixed, so a picture only changes when the game does. The list is in
`tools/screenList.mjs`.

- [Before the first drive](#before-the-first-drive)
- [The menu](#the-menu)
- [Maps](#maps)
- [Controls](#controls)
- [Play together](#play-together)
- [While driving](#while-driving)
- [In the plane and in the train](#in-the-plane-and-in-the-train)

## Before the first drive

### It loads

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/start_loading_computer.webp"><img src="screens/start_loading_computer.webp" alt="It loads" width="520"></a> | <a href="screens/start_loading_phone.webp"><img src="screens/start_loading_phone.webp" alt="It loads" width="400"></a> | <a href="screens/start_loading_upright.webp"><img src="screens/start_loading_upright.webp" alt="It loads" width="150"></a> |
| `start_loading_computer` | `start_loading_phone` | `start_loading_upright` |

### A part of it did not arrive

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/start_failed_computer.webp"><img src="screens/start_failed_computer.webp" alt="A part of it did not arrive" width="520"></a> | <a href="screens/start_failed_phone.webp"><img src="screens/start_failed_phone.webp" alt="A part of it did not arrive" width="400"></a> | <a href="screens/start_failed_upright.webp"><img src="screens/start_failed_upright.webp" alt="A part of it did not arrive" width="150"></a> |
| `start_failed_computer` | `start_failed_phone` | `start_failed_upright` |

### The first screen

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/start_title_computer.webp"><img src="screens/start_title_computer.webp" alt="The first screen" width="520"></a> | <a href="screens/start_title_phone.webp"><img src="screens/start_title_phone.webp" alt="The first screen" width="400"></a> | <a href="screens/start_title_upright.webp"><img src="screens/start_title_upright.webp" alt="The first screen" width="150"></a> |
| `start_title_computer` | `start_title_phone` | `start_title_upright` |

### The first screen for somebody who has played before

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/start_title_again_computer.webp"><img src="screens/start_title_again_computer.webp" alt="The first screen for somebody who has played before" width="520"></a> | <a href="screens/start_title_again_phone.webp"><img src="screens/start_title_again_phone.webp" alt="The first screen for somebody who has played before" width="400"></a> | <a href="screens/start_title_again_upright.webp"><img src="screens/start_title_again_upright.webp" alt="The first screen for somebody who has played before" width="150"></a> |
| `start_title_again_computer` | `start_title_again_phone` | `start_title_again_upright` |

### What is new

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/start_news_computer.webp"><img src="screens/start_news_computer.webp" alt="What is new" width="520"></a> | <a href="screens/start_news_phone.webp"><img src="screens/start_news_phone.webp" alt="What is new" width="400"></a> | <a href="screens/start_news_upright.webp"><img src="screens/start_news_upright.webp" alt="What is new" width="150"></a> |
| `start_news_computer` | `start_news_phone` | `start_news_upright` |

## The menu

### Break time

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_pause_computer.webp"><img src="screens/menu_pause_computer.webp" alt="Break time" width="520"></a> | <a href="screens/menu_pause_phone.webp"><img src="screens/menu_pause_phone.webp" alt="Break time" width="400"></a> | <a href="screens/menu_pause_upright.webp"><img src="screens/menu_pause_upright.webp" alt="Break time" width="150"></a> |
| `menu_pause_computer` | `menu_pause_phone` | `menu_pause_upright` |

### Break time in the middle of a job

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_pause_job_computer.webp"><img src="screens/menu_pause_job_computer.webp" alt="Break time in the middle of a job" width="520"></a> | <a href="screens/menu_pause_job_phone.webp"><img src="screens/menu_pause_job_phone.webp" alt="Break time in the middle of a job" width="400"></a> | <a href="screens/menu_pause_job_upright.webp"><img src="screens/menu_pause_job_upright.webp" alt="Break time in the middle of a job" width="150"></a> |
| `menu_pause_job_computer` | `menu_pause_job_phone` | `menu_pause_job_upright` |

### Break time in a police chase

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_pause_chase_computer.webp"><img src="screens/menu_pause_chase_computer.webp" alt="Break time in a police chase" width="520"></a> | <a href="screens/menu_pause_chase_phone.webp"><img src="screens/menu_pause_chase_phone.webp" alt="Break time in a police chase" width="400"></a> | <a href="screens/menu_pause_chase_upright.webp"><img src="screens/menu_pause_chase_upright.webp" alt="Break time in a police chase" width="150"></a> |
| `menu_pause_chase_computer` | `menu_pause_chase_phone` | `menu_pause_chase_upright` |

### Things to do

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_tasks_computer.webp"><img src="screens/menu_tasks_computer.webp" alt="Things to do" width="520"></a> | <a href="screens/menu_tasks_phone.webp"><img src="screens/menu_tasks_phone.webp" alt="Things to do" width="400"></a> | <a href="screens/menu_tasks_upright.webp"><img src="screens/menu_tasks_upright.webp" alt="Things to do" width="150"></a> |
| `menu_tasks_computer` | `menu_tasks_phone` | `menu_tasks_upright` |

### Really stop this job?

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_stop_job_computer.webp"><img src="screens/menu_stop_job_computer.webp" alt="Really stop this job?" width="520"></a> | <a href="screens/menu_stop_job_phone.webp"><img src="screens/menu_stop_job_phone.webp" alt="Really stop this job?" width="400"></a> | <a href="screens/menu_stop_job_upright.webp"><img src="screens/menu_stop_job_upright.webp" alt="Really stop this job?" width="150"></a> |
| `menu_stop_job_computer` | `menu_stop_job_phone` | `menu_stop_job_upright` |

### All games

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_games_computer.webp"><img src="screens/menu_games_computer.webp" alt="All games" width="520"></a> | <a href="screens/menu_games_phone.webp"><img src="screens/menu_games_phone.webp" alt="All games" width="400"></a> | <a href="screens/menu_games_upright.webp"><img src="screens/menu_games_upright.webp" alt="All games" width="150"></a> |
| `menu_games_computer` | `menu_games_phone` | `menu_games_upright` |

### A game for one, against the computer

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_ball_computer.webp"><img src="screens/menu_ball_computer.webp" alt="A game for one, against the computer" width="520"></a> | <a href="screens/menu_ball_phone.webp"><img src="screens/menu_ball_phone.webp" alt="A game for one, against the computer" width="400"></a> | <a href="screens/menu_ball_upright.webp"><img src="screens/menu_ball_upright.webp" alt="A game for one, against the computer" width="150"></a> |
| `menu_ball_computer` | `menu_ball_phone` | `menu_ball_upright` |

### The derby, before it begins

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_derby_computer.webp"><img src="screens/menu_derby_computer.webp" alt="The derby, before it begins" width="520"></a> | <a href="screens/menu_derby_phone.webp"><img src="screens/menu_derby_phone.webp" alt="The derby, before it begins" width="400"></a> | <a href="screens/menu_derby_upright.webp"><img src="screens/menu_derby_upright.webp" alt="The derby, before it begins" width="150"></a> |
| `menu_derby_computer` | `menu_derby_phone` | `menu_derby_upright` |

### Police chase

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_chase_computer.webp"><img src="screens/menu_chase_computer.webp" alt="Police chase" width="520"></a> | <a href="screens/menu_chase_phone.webp"><img src="screens/menu_chase_phone.webp" alt="Police chase" width="400"></a> | <a href="screens/menu_chase_upright.webp"><img src="screens/menu_chase_upright.webp" alt="Police chase" width="150"></a> |
| `menu_chase_computer` | `menu_chase_phone` | `menu_chase_upright` |

### Goals

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_goals_computer.webp"><img src="screens/menu_goals_computer.webp" alt="Goals" width="520"></a> | <a href="screens/menu_goals_phone.webp"><img src="screens/menu_goals_phone.webp" alt="Goals" width="400"></a> | <a href="screens/menu_goals_upright.webp"><img src="screens/menu_goals_upright.webp" alt="Goals" width="150"></a> |
| `menu_goals_computer` | `menu_goals_phone` | `menu_goals_upright` |

### Surprises

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_surprises_computer.webp"><img src="screens/menu_surprises_computer.webp" alt="Surprises" width="520"></a> | <a href="screens/menu_surprises_phone.webp"><img src="screens/menu_surprises_phone.webp" alt="Surprises" width="400"></a> | <a href="screens/menu_surprises_upright.webp"><img src="screens/menu_surprises_upright.webp" alt="Surprises" width="150"></a> |
| `menu_surprises_computer` | `menu_surprises_phone` | `menu_surprises_upright` |

### Settings

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_settings_computer.webp"><img src="screens/menu_settings_computer.webp" alt="Settings" width="520"></a> | <a href="screens/menu_settings_phone.webp"><img src="screens/menu_settings_phone.webp" alt="Settings" width="400"></a> | <a href="screens/menu_settings_upright.webp"><img src="screens/menu_settings_upright.webp" alt="Settings" width="150"></a> |
| `menu_settings_computer` | `menu_settings_phone` | `menu_settings_upright` |

### Settings, further down

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_settings_end_computer.webp"><img src="screens/menu_settings_end_computer.webp" alt="Settings, further down" width="520"></a> | <a href="screens/menu_settings_end_phone.webp"><img src="screens/menu_settings_end_phone.webp" alt="Settings, further down" width="400"></a> | <a href="screens/menu_settings_end_upright.webp"><img src="screens/menu_settings_end_upright.webp" alt="Settings, further down" width="150"></a> |
| `menu_settings_end_computer` | `menu_settings_end_phone` | `menu_settings_end_upright` |

### The garage

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_garage_computer.webp"><img src="screens/menu_garage_computer.webp" alt="The garage" width="520"></a> | <a href="screens/menu_garage_phone.webp"><img src="screens/menu_garage_phone.webp" alt="The garage" width="400"></a> | <a href="screens/menu_garage_upright.webp"><img src="screens/menu_garage_upright.webp" alt="The garage" width="150"></a> |
| `menu_garage_computer` | `menu_garage_phone` | `menu_garage_upright` |

### The tuning shop

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_tuning_computer.webp"><img src="screens/menu_tuning_computer.webp" alt="The tuning shop" width="520"></a> | <a href="screens/menu_tuning_phone.webp"><img src="screens/menu_tuning_phone.webp" alt="The tuning shop" width="400"></a> | <a href="screens/menu_tuning_upright.webp"><img src="screens/menu_tuning_upright.webp" alt="The tuning shop" width="150"></a> |
| `menu_tuning_computer` | `menu_tuning_phone` | `menu_tuning_upright` |

### One part: what gets better, and what gets worse

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_part_computer.webp"><img src="screens/menu_part_computer.webp" alt="One part: what gets better, and what gets worse" width="520"></a> | <a href="screens/menu_part_phone.webp"><img src="screens/menu_part_phone.webp" alt="One part: what gets better, and what gets worse" width="400"></a> | <a href="screens/menu_part_upright.webp"><img src="screens/menu_part_upright.webp" alt="One part: what gets better, and what gets worse" width="150"></a> |
| `menu_part_computer` | `menu_part_phone` | `menu_part_upright` |

### The garage, further down

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/menu_garage_end_computer.webp"><img src="screens/menu_garage_end_computer.webp" alt="The garage, further down" width="520"></a> | <a href="screens/menu_garage_end_phone.webp"><img src="screens/menu_garage_end_phone.webp" alt="The garage, further down" width="400"></a> | <a href="screens/menu_garage_end_upright.webp"><img src="screens/menu_garage_end_upright.webp" alt="The garage, further down" width="150"></a> |
| `menu_garage_end_computer` | `menu_garage_end_phone` | `menu_garage_end_upright` |

## Maps

### The map

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/map_open_computer.webp"><img src="screens/map_open_computer.webp" alt="The map" width="520"></a> | <a href="screens/map_open_phone.webp"><img src="screens/map_open_phone.webp" alt="The map" width="400"></a> | <a href="screens/map_open_upright.webp"><img src="screens/map_open_upright.webp" alt="The map" width="150"></a> |
| `map_open_computer` | `map_open_phone` | `map_open_upright` |

### A place that somebody has pointed at

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/map_picked_computer.webp"><img src="screens/map_picked_computer.webp" alt="A place that somebody has pointed at" width="520"></a> | <a href="screens/map_picked_phone.webp"><img src="screens/map_picked_phone.webp" alt="A place that somebody has pointed at" width="400"></a> | <a href="screens/map_picked_upright.webp"><img src="screens/map_picked_upright.webp" alt="A place that somebody has pointed at" width="150"></a> |
| `map_picked_computer` | `map_picked_phone` | `map_picked_upright` |

### Moving the pin without a mouse

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/map_pin_computer.webp"><img src="screens/map_pin_computer.webp" alt="Moving the pin without a mouse" width="520"></a> | <a href="screens/map_pin_phone.webp"><img src="screens/map_pin_phone.webp" alt="Moving the pin without a mouse" width="400"></a> | <a href="screens/map_pin_upright.webp"><img src="screens/map_pin_upright.webp" alt="Moving the pin without a mouse" width="150"></a> |
| `map_pin_computer` | `map_pin_phone` | `map_pin_upright` |

### Which map?

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/map_list_computer.webp"><img src="screens/map_list_computer.webp" alt="Which map?" width="520"></a> | <a href="screens/map_list_phone.webp"><img src="screens/map_list_phone.webp" alt="Which map?" width="400"></a> | <a href="screens/map_list_upright.webp"><img src="screens/map_list_upright.webp" alt="Which map?" width="150"></a> |
| `map_list_computer` | `map_list_phone` | `map_list_upright` |

## Controls

### What is there

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_devices_computer.webp"><img src="screens/controls_devices_computer.webp" alt="What is there" width="520"></a> | <a href="screens/controls_devices_phone.webp"><img src="screens/controls_devices_phone.webp" alt="What is there" width="400"></a> | <a href="screens/controls_devices_upright.webp"><img src="screens/controls_devices_upright.webp" alt="What is there" width="150"></a> |
| `controls_devices_computer` | `controls_devices_phone` | `controls_devices_upright` |

### The keys

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_keys_computer.webp"><img src="screens/controls_keys_computer.webp" alt="The keys" width="520"></a> | <a href="screens/controls_keys_phone.webp"><img src="screens/controls_keys_phone.webp" alt="The keys" width="400"></a> | <a href="screens/controls_keys_upright.webp"><img src="screens/controls_keys_upright.webp" alt="The keys" width="150"></a> |
| `controls_keys_computer` | `controls_keys_phone` | `controls_keys_upright` |

### Another key for something

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_keys_ask_computer.webp"><img src="screens/controls_keys_ask_computer.webp" alt="Another key for something" width="520"></a> | <a href="screens/controls_keys_ask_phone.webp"><img src="screens/controls_keys_ask_phone.webp" alt="Another key for something" width="400"></a> | <a href="screens/controls_keys_ask_upright.webp"><img src="screens/controls_keys_ask_upright.webp" alt="Another key for something" width="150"></a> |
| `controls_keys_ask_computer` | `controls_keys_ask_phone` | `controls_keys_ask_upright` |

### The buttons of a controller

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_controller_computer.webp"><img src="screens/controls_controller_computer.webp" alt="The buttons of a controller" width="520"></a> | <a href="screens/controls_controller_phone.webp"><img src="screens/controls_controller_phone.webp" alt="The buttons of a controller" width="400"></a> | <a href="screens/controls_controller_upright.webp"><img src="screens/controls_controller_upright.webp" alt="The buttons of a controller" width="150"></a> |
| `controls_controller_computer` | `controls_controller_phone` | `controls_controller_upright` |

### The setup of a wheel begins

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_wheel_start_computer.webp"><img src="screens/controls_wheel_start_computer.webp" alt="The setup of a wheel begins" width="520"></a> | <a href="screens/controls_wheel_start_phone.webp"><img src="screens/controls_wheel_start_phone.webp" alt="The setup of a wheel begins" width="400"></a> | <a href="screens/controls_wheel_start_upright.webp"><img src="screens/controls_wheel_start_upright.webp" alt="The setup of a wheel begins" width="150"></a> |
| `controls_wheel_start_computer` | `controls_wheel_start_phone` | `controls_wheel_start_upright` |

### The setup asks for a pedal

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_wheel_ask_computer.webp"><img src="screens/controls_wheel_ask_computer.webp" alt="The setup asks for a pedal" width="520"></a> | <a href="screens/controls_wheel_ask_phone.webp"><img src="screens/controls_wheel_ask_phone.webp" alt="The setup asks for a pedal" width="400"></a> | <a href="screens/controls_wheel_ask_upright.webp"><img src="screens/controls_wheel_ask_upright.webp" alt="The setup asks for a pedal" width="150"></a> |
| `controls_wheel_ask_computer` | `controls_wheel_ask_phone` | `controls_wheel_ask_upright` |

### Everything is set up, and one can try it

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_wheel_test_computer.webp"><img src="screens/controls_wheel_test_computer.webp" alt="Everything is set up, and one can try it" width="520"></a> | <a href="screens/controls_wheel_test_phone.webp"><img src="screens/controls_wheel_test_phone.webp" alt="Everything is set up, and one can try it" width="400"></a> | <a href="screens/controls_wheel_test_upright.webp"><img src="screens/controls_wheel_test_upright.webp" alt="Everything is set up, and one can try it" width="150"></a> |
| `controls_wheel_test_computer` | `controls_wheel_test_phone` | `controls_wheel_test_upright` |

### One thing of the wheel can be changed

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/controls_wheel_list_computer.webp"><img src="screens/controls_wheel_list_computer.webp" alt="One thing of the wheel can be changed" width="520"></a> | <a href="screens/controls_wheel_list_phone.webp"><img src="screens/controls_wheel_list_phone.webp" alt="One thing of the wheel can be changed" width="400"></a> | <a href="screens/controls_wheel_list_upright.webp"><img src="screens/controls_wheel_list_upright.webp" alt="One thing of the wheel can be changed" width="150"></a> |
| `controls_wheel_list_computer` | `controls_wheel_list_phone` | `controls_wheel_list_upright` |

## Play together

### Nobody is there yet

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_alone_computer.webp"><img src="screens/together_alone_computer.webp" alt="Nobody is there yet" width="520"></a> | <a href="screens/together_alone_phone.webp"><img src="screens/together_alone_phone.webp" alt="Nobody is there yet" width="400"></a> | <a href="screens/together_alone_upright.webp"><img src="screens/together_alone_upright.webp" alt="Nobody is there yet" width="150"></a> |
| `together_alone_computer` | `together_alone_phone` | `together_alone_upright` |

### The number of a room

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_number_computer.webp"><img src="screens/together_number_computer.webp" alt="The number of a room" width="520"></a> | <a href="screens/together_number_phone.webp"><img src="screens/together_number_phone.webp" alt="The number of a room" width="400"></a> | <a href="screens/together_number_upright.webp"><img src="screens/together_number_upright.webp" alt="The number of a room" width="150"></a> |
| `together_number_computer` | `together_number_phone` | `together_number_upright` |

### It did not work

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_trouble_computer.webp"><img src="screens/together_trouble_computer.webp" alt="It did not work" width="520"></a> | <a href="screens/together_trouble_phone.webp"><img src="screens/together_trouble_phone.webp" alt="It did not work" width="400"></a> | <a href="screens/together_trouble_upright.webp"><img src="screens/together_trouble_upright.webp" alt="It did not work" width="150"></a> |
| `together_trouble_computer` | `together_trouble_phone` | `together_trouble_upright` |

### The room is open, and nobody else is in

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_waits_computer.webp"><img src="screens/together_waits_computer.webp" alt="The room is open, and nobody else is in" width="520"></a> | <a href="screens/together_waits_phone.webp"><img src="screens/together_waits_phone.webp" alt="The room is open, and nobody else is in" width="400"></a> | <a href="screens/together_waits_upright.webp"><img src="screens/together_waits_upright.webp" alt="The room is open, and nobody else is in" width="150"></a> |
| `together_waits_computer` | `together_waits_phone` | `together_waits_upright` |

### Four in one room

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_room_computer.webp"><img src="screens/together_room_computer.webp" alt="Four in one room" width="520"></a> | <a href="screens/together_room_phone.webp"><img src="screens/together_room_phone.webp" alt="Four in one room" width="400"></a> | <a href="screens/together_room_upright.webp"><img src="screens/together_room_upright.webp" alt="Four in one room" width="150"></a> |
| `together_room_computer` | `together_room_phone` | `together_room_upright` |

### All games for a room

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_games_computer.webp"><img src="screens/together_games_computer.webp" alt="All games for a room" width="520"></a> | <a href="screens/together_games_phone.webp"><img src="screens/together_games_phone.webp" alt="All games for a room" width="400"></a> | <a href="screens/together_games_upright.webp"><img src="screens/together_games_upright.webp" alt="All games for a room" width="150"></a> |
| `together_games_computer` | `together_games_phone` | `together_games_upright` |

### Ball in the stadium: how it goes

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_ball_computer.webp"><img src="screens/together_ball_computer.webp" alt="Ball in the stadium: how it goes" width="520"></a> | <a href="screens/together_ball_phone.webp"><img src="screens/together_ball_phone.webp" alt="Ball in the stadium: how it goes" width="400"></a> | <a href="screens/together_ball_upright.webp"><img src="screens/together_ball_upright.webp" alt="Ball in the stadium: how it goes" width="150"></a> |
| `together_ball_computer` | `together_ball_phone` | `together_ball_upright` |

### Ball in the stadium: two against two

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_field_computer.webp"><img src="screens/together_field_computer.webp" alt="Ball in the stadium: two against two" width="520"></a> | <a href="screens/together_field_phone.webp"><img src="screens/together_field_phone.webp" alt="Ball in the stadium: two against two" width="400"></a> | <a href="screens/together_field_upright.webp"><img src="screens/together_field_upright.webp" alt="Ball in the stadium: two against two" width="150"></a> |
| `together_field_computer` | `together_field_phone` | `together_field_upright` |

### Tag: this player is "it"

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_tag_computer.webp"><img src="screens/together_tag_computer.webp" alt="Tag: this player is "it"" width="520"></a> | <a href="screens/together_tag_phone.webp"><img src="screens/together_tag_phone.webp" alt="Tag: this player is "it"" width="400"></a> | <a href="screens/together_tag_upright.webp"><img src="screens/together_tag_upright.webp" alt="Tag: this player is "it"" width="150"></a> |
| `together_tag_computer` | `together_tag_phone` | `together_tag_upright` |

### Hide and seek: the others hide, and one sees nothing

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_hide_computer.webp"><img src="screens/together_hide_computer.webp" alt="Hide and seek: the others hide, and one sees nothing" width="520"></a> | <a href="screens/together_hide_phone.webp"><img src="screens/together_hide_phone.webp" alt="Hide and seek: the others hide, and one sees nothing" width="400"></a> | <a href="screens/together_hide_upright.webp"><img src="screens/together_hide_upright.webp" alt="Hide and seek: the others hide, and one sees nothing" width="150"></a> |
| `together_hide_computer` | `together_hide_phone` | `together_hide_upright` |

### Cops and robbers: how it goes

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_rules_computer.webp"><img src="screens/together_rules_computer.webp" alt="Cops and robbers: how it goes" width="520"></a> | <a href="screens/together_rules_phone.webp"><img src="screens/together_rules_phone.webp" alt="Cops and robbers: how it goes" width="400"></a> | <a href="screens/together_rules_upright.webp"><img src="screens/together_rules_upright.webp" alt="Cops and robbers: how it goes" width="150"></a> |
| `together_rules_computer` | `together_rules_phone` | `together_rules_upright` |

### Paint in the sky: how it goes

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_paint_computer.webp"><img src="screens/together_paint_computer.webp" alt="Paint in the sky: how it goes" width="520"></a> | <a href="screens/together_paint_phone.webp"><img src="screens/together_paint_phone.webp" alt="Paint in the sky: how it goes" width="400"></a> | <a href="screens/together_paint_upright.webp"><img src="screens/together_paint_upright.webp" alt="Paint in the sky: how it goes" width="150"></a> |
| `together_paint_computer` | `together_paint_phone` | `together_paint_upright` |

### Somebody asks whether one plays

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_question_computer.webp"><img src="screens/together_question_computer.webp" alt="Somebody asks whether one plays" width="520"></a> | <a href="screens/together_question_phone.webp"><img src="screens/together_question_phone.webp" alt="Somebody asks whether one plays" width="400"></a> | <a href="screens/together_question_upright.webp"><img src="screens/together_question_upright.webp" alt="Somebody asks whether one plays" width="150"></a> |
| `together_question_computer` | `together_question_phone` | `together_question_upright` |

### One has asked the others

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_asked_computer.webp"><img src="screens/together_asked_computer.webp" alt="One has asked the others" width="520"></a> | <a href="screens/together_asked_phone.webp"><img src="screens/together_asked_phone.webp" alt="One has asked the others" width="400"></a> | <a href="screens/together_asked_upright.webp"><img src="screens/together_asked_upright.webp" alt="One has asked the others" width="150"></a> |
| `together_asked_computer` | `together_asked_phone` | `together_asked_upright` |

### Which race?

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_courses_computer.webp"><img src="screens/together_courses_computer.webp" alt="Which race?" width="520"></a> | <a href="screens/together_courses_phone.webp"><img src="screens/together_courses_phone.webp" alt="Which race?" width="400"></a> | <a href="screens/together_courses_upright.webp"><img src="screens/together_courses_upright.webp" alt="Which race?" width="150"></a> |
| `together_courses_computer` | `together_courses_phone` | `together_courses_upright` |

### Driving around with others

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_drive_computer.webp"><img src="screens/together_drive_computer.webp" alt="Driving around with others" width="520"></a> | <a href="screens/together_drive_phone.webp"><img src="screens/together_drive_phone.webp" alt="Driving around with others" width="400"></a> | <a href="screens/together_drive_upright.webp"><img src="screens/together_drive_upright.webp" alt="Driving around with others" width="150"></a> |
| `together_drive_computer` | `together_drive_phone` | `together_drive_upright` |

### Cops and robbers: in a moment

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_ready_computer.webp"><img src="screens/together_ready_computer.webp" alt="Cops and robbers: in a moment" width="520"></a> | <a href="screens/together_ready_phone.webp"><img src="screens/together_ready_phone.webp" alt="Cops and robbers: in a moment" width="400"></a> | <a href="screens/together_ready_upright.webp"><img src="screens/together_ready_upright.webp" alt="Cops and robbers: in a moment" width="150"></a> |
| `together_ready_computer` | `together_ready_phone` | `together_ready_upright` |

### Cops and robbers: the robber, and somebody is close

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_robber_computer.webp"><img src="screens/together_robber_computer.webp" alt="Cops and robbers: the robber, and somebody is close" width="520"></a> | <a href="screens/together_robber_phone.webp"><img src="screens/together_robber_phone.webp" alt="Cops and robbers: the robber, and somebody is close" width="400"></a> | <a href="screens/together_robber_upright.webp"><img src="screens/together_robber_upright.webp" alt="Cops and robbers: the robber, and somebody is close" width="150"></a> |
| `together_robber_computer` | `together_robber_phone` | `together_robber_upright` |

### Cops and robbers: one of the police

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_police_computer.webp"><img src="screens/together_police_computer.webp" alt="Cops and robbers: one of the police" width="520"></a> | <a href="screens/together_police_phone.webp"><img src="screens/together_police_phone.webp" alt="Cops and robbers: one of the police" width="400"></a> | <a href="screens/together_police_upright.webp"><img src="screens/together_police_upright.webp" alt="Cops and robbers: one of the police" width="150"></a> |
| `together_police_computer` | `together_police_phone` | `together_police_upright` |

### Cops and robbers: the robber got away

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_result_computer.webp"><img src="screens/together_result_computer.webp" alt="Cops and robbers: the robber got away" width="520"></a> | <a href="screens/together_result_phone.webp"><img src="screens/together_result_phone.webp" alt="Cops and robbers: the robber got away" width="400"></a> | <a href="screens/together_result_upright.webp"><img src="screens/together_result_upright.webp" alt="Cops and robbers: the robber got away" width="150"></a> |
| `together_result_computer` | `together_result_phone` | `together_result_upright` |

### A race of four

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/together_race_computer.webp"><img src="screens/together_race_computer.webp" alt="A race of four" width="520"></a> | <a href="screens/together_race_phone.webp"><img src="screens/together_race_phone.webp" alt="A race of four" width="400"></a> | <a href="screens/together_race_upright.webp"><img src="screens/together_race_upright.webp" alt="A race of four" width="150"></a> |
| `together_race_computer` | `together_race_phone` | `together_race_upright` |

## While driving

### From behind

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_behind_computer.webp"><img src="screens/drive_behind_computer.webp" alt="From behind" width="520"></a> | <a href="screens/drive_behind_phone.webp"><img src="screens/drive_behind_phone.webp" alt="From behind" width="400"></a> | <a href="screens/drive_behind_upright.webp"><img src="screens/drive_behind_upright.webp" alt="From behind" width="150"></a> |
| `drive_behind_computer` | `drive_behind_phone` | `drive_behind_upright` |

### From inside

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_inside_computer.webp"><img src="screens/drive_inside_computer.webp" alt="From inside" width="520"></a> | <a href="screens/drive_inside_phone.webp"><img src="screens/drive_inside_phone.webp" alt="From inside" width="400"></a> | <a href="screens/drive_inside_upright.webp"><img src="screens/drive_inside_upright.webp" alt="From inside" width="150"></a> |
| `drive_inside_computer` | `drive_inside_phone` | `drive_inside_upright` |

### At night

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_night_computer.webp"><img src="screens/drive_night_computer.webp" alt="At night" width="520"></a> | <a href="screens/drive_night_phone.webp"><img src="screens/drive_night_phone.webp" alt="At night" width="400"></a> | <a href="screens/drive_night_upright.webp"><img src="screens/drive_night_upright.webp" alt="At night" width="150"></a> |
| `drive_night_computer` | `drive_night_phone` | `drive_night_upright` |

### A job begins

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_job_begins_computer.webp"><img src="screens/drive_job_begins_computer.webp" alt="A job begins" width="520"></a> | <a href="screens/drive_job_begins_phone.webp"><img src="screens/drive_job_begins_phone.webp" alt="A job begins" width="400"></a> | <a href="screens/drive_job_begins_upright.webp"><img src="screens/drive_job_begins_upright.webp" alt="A job begins" width="150"></a> |
| `drive_job_begins_computer` | `drive_job_begins_phone` | `drive_job_begins_upright` |

### In the middle of a job

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_job_computer.webp"><img src="screens/drive_job_computer.webp" alt="In the middle of a job" width="520"></a> | <a href="screens/drive_job_phone.webp"><img src="screens/drive_job_phone.webp" alt="In the middle of a job" width="400"></a> | <a href="screens/drive_job_upright.webp"><img src="screens/drive_job_upright.webp" alt="In the middle of a job" width="150"></a> |
| `drive_job_computer` | `drive_job_phone` | `drive_job_upright` |

### The first one is delivered, and somebody says thank you

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_job_stop_computer.webp"><img src="screens/drive_job_stop_computer.webp" alt="The first one is delivered, and somebody says thank you" width="520"></a> | <a href="screens/drive_job_stop_phone.webp"><img src="screens/drive_job_stop_phone.webp" alt="The first one is delivered, and somebody says thank you" width="400"></a> | <a href="screens/drive_job_stop_upright.webp"><img src="screens/drive_job_stop_upright.webp" alt="The first one is delivered, and somebody says thank you" width="150"></a> |
| `drive_job_stop_computer` | `drive_job_stop_phone` | `drive_job_stop_upright` |

### The last one is delivered: one message says what there was for all of it

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_job_done_computer.webp"><img src="screens/drive_job_done_computer.webp" alt="The last one is delivered: one message says what there was for all of it" width="520"></a> | <a href="screens/drive_job_done_phone.webp"><img src="screens/drive_job_done_phone.webp" alt="The last one is delivered: one message says what there was for all of it" width="400"></a> | <a href="screens/drive_job_done_upright.webp"><img src="screens/drive_job_done_upright.webp" alt="The last one is delivered: one message says what there was for all of it" width="150"></a> |
| `drive_job_done_computer` | `drive_job_done_phone` | `drive_job_done_upright` |

### A race

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_race_computer.webp"><img src="screens/drive_race_computer.webp" alt="A race" width="520"></a> | <a href="screens/drive_race_phone.webp"><img src="screens/drive_race_phone.webp" alt="A race" width="400"></a> | <a href="screens/drive_race_upright.webp"><img src="screens/drive_race_upright.webp" alt="A race" width="150"></a> |
| `drive_race_computer` | `drive_race_phone` | `drive_race_upright` |

### A goal is reached, with a new star

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_goal_computer.webp"><img src="screens/drive_goal_computer.webp" alt="A goal is reached, with a new star" width="520"></a> | <a href="screens/drive_goal_phone.webp"><img src="screens/drive_goal_phone.webp" alt="A goal is reached, with a new star" width="400"></a> | <a href="screens/drive_goal_upright.webp"><img src="screens/drive_goal_upright.webp" alt="A goal is reached, with a new star" width="150"></a> |
| `drive_goal_computer` | `drive_goal_phone` | `drive_goal_upright` |

### A chase from the menu, and they have a hold of the car

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_chase_computer.webp"><img src="screens/drive_chase_computer.webp" alt="A chase from the menu, and they have a hold of the car" width="520"></a> | <a href="screens/drive_chase_phone.webp"><img src="screens/drive_chase_phone.webp" alt="A chase from the menu, and they have a hold of the car" width="400"></a> | <a href="screens/drive_chase_upright.webp"><img src="screens/drive_chase_upright.webp" alt="A chase from the menu, and they have a hold of the car" width="150"></a> |
| `drive_chase_computer` | `drive_chase_phone` | `drive_chase_upright` |

### A chase from the menu, and they have caught it

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_chase_lost_computer.webp"><img src="screens/drive_chase_lost_computer.webp" alt="A chase from the menu, and they have caught it" width="520"></a> | <a href="screens/drive_chase_lost_phone.webp"><img src="screens/drive_chase_lost_phone.webp" alt="A chase from the menu, and they have caught it" width="400"></a> | <a href="screens/drive_chase_lost_upright.webp"><img src="screens/drive_chase_lost_upright.webp" alt="A chase from the menu, and they have caught it" width="150"></a> |
| `drive_chase_lost_computer` | `drive_chase_lost_phone` | `drive_chase_lost_upright` |

### The car is broken

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_broken_computer.webp"><img src="screens/drive_broken_computer.webp" alt="The car is broken" width="520"></a> | <a href="screens/drive_broken_phone.webp"><img src="screens/drive_broken_phone.webp" alt="The car is broken" width="400"></a> | <a href="screens/drive_broken_upright.webp"><img src="screens/drive_broken_upright.webp" alt="The car is broken" width="150"></a> |
| `drive_broken_computer` | `drive_broken_phone` | `drive_broken_upright` |

### Something in the night

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/drive_mail_computer.webp"><img src="screens/drive_mail_computer.webp" alt="Something in the night" width="520"></a> | <a href="screens/drive_mail_phone.webp"><img src="screens/drive_mail_phone.webp" alt="Something in the night" width="400"></a> | <a href="screens/drive_mail_upright.webp"><img src="screens/drive_mail_upright.webp" alt="Something in the night" width="150"></a> |
| `drive_mail_computer` | `drive_mail_phone` | `drive_mail_upright` |

## In the plane and in the train

### Which plane?

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_planes_computer.webp"><img src="screens/ride_planes_computer.webp" alt="Which plane?" width="520"></a> | <a href="screens/ride_planes_phone.webp"><img src="screens/ride_planes_phone.webp" alt="Which plane?" width="400"></a> | <a href="screens/ride_planes_upright.webp"><img src="screens/ride_planes_upright.webp" alt="Which plane?" width="150"></a> |
| `ride_planes_computer` | `ride_planes_phone` | `ride_planes_upright` |

### Just got into the plane

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_plane_begins_computer.webp"><img src="screens/ride_plane_begins_computer.webp" alt="Just got into the plane" width="520"></a> | <a href="screens/ride_plane_begins_phone.webp"><img src="screens/ride_plane_begins_phone.webp" alt="Just got into the plane" width="400"></a> | <a href="screens/ride_plane_begins_upright.webp"><img src="screens/ride_plane_begins_upright.webp" alt="Just got into the plane" width="150"></a> |
| `ride_plane_begins_computer` | `ride_plane_begins_phone` | `ride_plane_begins_upright` |

### In the air, with the next ring in front

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_plane_computer.webp"><img src="screens/ride_plane_computer.webp" alt="In the air, with the next ring in front" width="520"></a> | <a href="screens/ride_plane_phone.webp"><img src="screens/ride_plane_phone.webp" alt="In the air, with the next ring in front" width="400"></a> | <a href="screens/ride_plane_upright.webp"><img src="screens/ride_plane_upright.webp" alt="In the air, with the next ring in front" width="150"></a> |
| `ride_plane_computer` | `ride_plane_phone` | `ride_plane_upright` |

### Shooting balloons with paint

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_plane_paint_computer.webp"><img src="screens/ride_plane_paint_computer.webp" alt="Shooting balloons with paint" width="520"></a> | <a href="screens/ride_plane_paint_phone.webp"><img src="screens/ride_plane_paint_phone.webp" alt="Shooting balloons with paint" width="400"></a> | <a href="screens/ride_plane_paint_upright.webp"><img src="screens/ride_plane_paint_upright.webp" alt="Shooting balloons with paint" width="150"></a> |
| `ride_plane_paint_computer` | `ride_plane_paint_phone` | `ride_plane_paint_upright` |

### On the rails

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_train_computer.webp"><img src="screens/ride_train_computer.webp" alt="On the rails" width="520"></a> | <a href="screens/ride_train_phone.webp"><img src="screens/ride_train_phone.webp" alt="On the rails" width="400"></a> | <a href="screens/ride_train_upright.webp"><img src="screens/ride_train_upright.webp" alt="On the rails" width="150"></a> |
| `ride_train_computer` | `ride_train_phone` | `ride_train_upright` |

### The train has to brake now

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_train_brake_computer.webp"><img src="screens/ride_train_brake_computer.webp" alt="The train has to brake now" width="520"></a> | <a href="screens/ride_train_brake_phone.webp"><img src="screens/ride_train_brake_phone.webp" alt="The train has to brake now" width="400"></a> | <a href="screens/ride_train_brake_upright.webp"><img src="screens/ride_train_brake_upright.webp" alt="The train has to brake now" width="150"></a> |
| `ride_train_brake_computer` | `ride_train_brake_phone` | `ride_train_brake_upright` |

### Break time in the plane

| Computer | Phone | Phone, held upright |
| --- | --- | --- |
| <a href="screens/ride_plane_menu_computer.webp"><img src="screens/ride_plane_menu_computer.webp" alt="Break time in the plane" width="520"></a> | <a href="screens/ride_plane_menu_phone.webp"><img src="screens/ride_plane_menu_phone.webp" alt="Break time in the plane" width="400"></a> | <a href="screens/ride_plane_menu_upright.webp"><img src="screens/ride_plane_menu_upright.webp" alt="Break time in the plane" width="150"></a> |
| `ride_plane_menu_computer` | `ride_plane_menu_phone` | `ride_plane_menu_upright` |
